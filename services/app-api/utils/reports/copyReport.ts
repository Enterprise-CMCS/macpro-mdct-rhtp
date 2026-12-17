import { batchPutComments, queryComments } from "../../storage/comments";
import { getReport as getReportFromDatabase } from "../../storage/reports";
import {
  ActionAnswerShape,
  PageElement,
  Report,
  RhtpSubType,
  AccordionGroupItem,
  AccordionGroupTemplate,
  AttachmentTableTemplate,
  Comment,
  ElementType,
  PageStatus,
  getSafeName,
  UploadData,
  TableCheckpointTemplate,
  CheckpointStatus,
} from "@rhtp/shared";
import KSUID from "ksuid";
import { queryUpload, batchPutUploads } from "../../storage/upload";
import s3 from "../../libs/s3-lib";
import { buildInitiativePages } from "../../forms/2026/rhtp/pages/initiatives/initiatives";
import { buildStatePolicyCommitments } from "../../forms/2026/rhtp/pages/state-policy-commitments/state-policy-commitments";

const SKIP_COPY_ANSWER_IDS = [
  "obligated-and-spent-funds-attachment",
  "initiative-narrative",
  "initiative-number-of-people-served",
  "commitment-notes",
];

const SKIP_COPY_PAGE_IDS = ["sustainability-and-highlights"];

//example: going from A2 to Q4, this key will not copyover but will copyover from Q3 to A2
const SKIP_ANNUAL_TO_QUARTERLY = ["commitment-attachments"];

const copyStatePolicyCommitments = (
  oldAccordions: AccordionGroupItem[],
  newAccordions: AccordionGroupItem[],
  annualToQuarterly?: boolean
) => {
  for (const oldAccordionItem of oldAccordions) {
    for (const oldChildItem of oldAccordionItem.elements) {
      if ("answer" in oldChildItem) {
        const newAccordionItem = newAccordions.find(
          (newAccordionItem) =>
            newAccordionItem.label === oldAccordionItem.label
        );

        const newChildItem = newAccordionItem?.elements.find(
          (newChildItem) => newChildItem.id === oldChildItem.id
        ) as PageElement;
        if (
          !newChildItem ||
          SKIP_COPY_ANSWER_IDS.includes(newChildItem.id) ||
          (annualToQuarterly &&
            SKIP_ANNUAL_TO_QUARTERLY.includes(newChildItem.id))
        )
          continue;
        if (oldChildItem?.type === newChildItem.type) {
          newChildItem.answer = structuredClone(oldChildItem.answer);
        }
      }
    }
  }
};

const copyAnswer = async (
  oldElements: PageElement[],
  newElements: PageElement[],
  newSubType: RhtpSubType,
  state: string,
  status?: PageStatus,
  annualToQuarterly?: boolean
) => {
  for (const oldElement of oldElements) {
    // Copying over State Policy Action Commitments
    if ("accordions" in oldElement) {
      const newElement = newElements.find(
        (newElement) => newElement.id === oldElement.id
      ) as AccordionGroupTemplate;
      if (newElement.accordions.length === 0) {
        const templatePage = await buildStatePolicyCommitments(state, {
          [state]: oldElement.accordions.map(({ label }) => ({
            label,
            status: "",
            links: [],
          })),
        });
        const templateGroup = templatePage.elements.find(
          (element) => element.id === oldElement.id
        ) as AccordionGroupTemplate;
        newElement.accordions = templateGroup.accordions;
      }
      copyStatePolicyCommitments(
        oldElement.accordions,
        newElement.accordions,
        annualToQuarterly
      );
    }

    const newElement = newElements.find(
      (newElement) => newElement.id === oldElement.id
    );
    // when copying, don't use pre-filled answers
    if (newElement && "answer" in newElement) {
      delete newElement.answer;
    }
    // disable all elements in an abandoned page
    if (status === PageStatus.ABANDONED) {
      (newElement as any).disabled = true;
    }
    if (!("answer" in oldElement)) {
      continue;
    }
    if (newElement?.type === oldElement.type) {
      if (newElement.id === "metrics-table") {
        newElement.answer = copyMetricAnswers(
          oldElement.answer as ActionAnswerShape[],
          newSubType
        );
      }
      if (newElement.id === "checkpoint-table") {
        newElement.answer = (oldElement as TableCheckpointTemplate).answer?.map(
          (checkpoint) => ({
            ...checkpoint,
            status:
              checkpoint.status === CheckpointStatus.REJECTED
                ? CheckpointStatus.NO_STATUS
                : checkpoint.status,
          })
        );
      } else if (SKIP_COPY_ANSWER_IDS.includes(newElement.id)) {
        delete newElement.answer;
      } else {
        newElement.answer = oldElement.answer;
      }
    }
  }
};

const copyMetricAnswers = (
  oldAnswerRows: ActionAnswerShape[],
  newSubType: RhtpSubType
) => {
  return oldAnswerRows.map((oldAnswerRow) => {
    const newAnswerRow = structuredClone(oldAnswerRow);
    const indexes = ["prevValue", "currValue"].map((key) =>
      oldAnswerRow.findIndex((row) => row.id === key)
    );
    newAnswerRow[indexes[0]].value = oldAnswerRow[indexes[1]].value ?? "";
    newAnswerRow[indexes[1]].value =
      newSubType === RhtpSubType.ANNUAL ? "" : newAnswerRow[indexes[1]].value;
    return newAnswerRow;
  });
};

// Initiative attachments: YES
// State policy commitment attachments: YES, but not on A -> Q copies
// Obligated and spent funds attachment: NO
// Sustainability attachments: NO
// (subject to change)
export const copyAttachmentsAndTheirComments = async (newReport: Report) => {
  const { pages, copyFromReportId, state, type, id } = newReport;
  const uploadsToCopy = [];

  // Initiative attachments
  const initiativeAttachmentsPage = pages.find(
    (page) => page.id === "initiative-attachments"
  );
  const initiativeAttachmentsTable = initiativeAttachmentsPage?.elements?.find(
    (element) => element.id === "initiative-attachments-table"
  ) as AttachmentTableTemplate;

  if (!initiativeAttachmentsTable?.answer) return;

  if ("answer" in initiativeAttachmentsTable) {
    for (const answer of initiativeAttachmentsTable.answer) {
      // Make sure that we always save as lowercase, despite what the friendly name says
      const filename = getSafeName(answer.attachment.name);

      const newFileId = `${KSUID.randomSync().string}_${filename}`;
      uploadsToCopy.push({
        fileId: newFileId,
        previousReportId: copyFromReportId,
        previousFileId: answer.attachment.fileId,
        uploadedState: state,
      });

      // mutating the answer to new fileId
      answer.attachment.fileId = newFileId;
    }
  }

  // State policy commitment attachments
  const statePolicyCommitmentsPage = pages.find(
    (page) => page.id === "state-policy-commitments"
  );
  const statePolicyGroup = statePolicyCommitmentsPage?.elements?.find(
    (element) => element.id === "state-policy-commitments-group"
  ) as AccordionGroupTemplate;
  for (const accordion of statePolicyGroup.accordions) {
    for (const element of accordion.elements) {
      if (element.type === ElementType.AttachmentArea && "answer" in element) {
        for (const answer of element.answer!) {
          const filename = getSafeName(answer.name);
          const newFileId = `${KSUID.randomSync().string}_${filename}`;
          uploadsToCopy.push({
            fileId: newFileId,
            previousReportId: copyFromReportId,
            previousFileId: answer.fileId,
            uploadedState: state,
          });

          // mutating the answer to new fileId
          answer.fileId = newFileId;
        }
      }
    }
  }

  const uploadsToBatchPut: UploadData[] = [];
  const commentsToBatchPut: Comment[] = [];

  // Update uploads in DynamoDB and copy files in S3
  // and prepare its comments to be copied
  for (const upload of uploadsToCopy) {
    const results = await queryUpload(
      upload.previousFileId,
      upload.uploadedState
    );
    if (!results.Items || results.Items.length === 0) {
      console.error(
        `No upload found for fileId: ${upload.previousFileId} and state: ${upload.uploadedState}`
      );
      continue;
    }

    const previousUpload = results.Items[0];
    uploadsToBatchPut.push({
      ...previousUpload,
      ...upload,
    } as UploadData);

    await s3.copyObject({
      Bucket: process.env.attachmentsBucketName,
      CopySource: `${process.env.attachmentsBucketName}/${type}/${state}/${copyFromReportId}/${previousUpload.fileId}`,
      Key: `${type}/${state}/${id}/${upload.fileId}`,
    });

    const comments = await queryComments(previousUpload.fileId, true);
    if (comments && comments.length > 0) {
      for (const comment of comments) {
        commentsToBatchPut.push({
          ...comment,
          contextId: upload.fileId,
          parentReportId: id,
        });
      }
    }
  }

  await batchPutUploads(uploadsToBatchPut);
  await batchPutComments(commentsToBatchPut);
};

export const copyReport = async (newReport: Report) => {
  const { copyFromReportId, pages: newPages, state, type, subType } = newReport;
  const reportToCopy = await getReportFromDatabase(
    type,
    state,
    copyFromReportId!
  );
  if (!reportToCopy) return;

  const annualToQuarterly =
    reportToCopy.subType === RhtpSubType.ANNUAL &&
    newReport.subType === RhtpSubType.QUARTERLY;

  for (const oldPage of reportToCopy.pages) {
    if (SKIP_COPY_PAGE_IDS.includes(oldPage.id)) continue;
    if (oldPage.elements) {
      let newPage = newPages.find((newPage) => newPage.id === oldPage.id);

      if (!newPage && "initiativeNumber" in oldPage) {
        const [initiativePage] = await buildInitiativePages(state, {
          [state]: [
            {
              id: oldPage.id,
              title: oldPage.title,
              initiativeNumber: oldPage.initiativeNumber,
              status: oldPage.status,
            },
          ],
        });
        newPage = initiativePage;
        newPages.push(newPage);
      }

      const newElements = newPage?.elements;
      if (!newElements) continue;

      if (newPage && newPage.status !== oldPage.status) {
        newPage.status = oldPage.status;
      }

      await copyAnswer(
        oldPage.elements,
        newElements,
        subType,
        state,
        newPage?.status,
        annualToQuarterly
      );
    }
  }

  await copyAttachmentsAndTheirComments(newReport);
};
