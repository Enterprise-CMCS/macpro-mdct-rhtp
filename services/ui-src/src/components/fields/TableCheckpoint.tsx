import { Stack, Button, Image, Flex, Heading, Text } from "@chakra-ui/react";
import {
  AttachmentStatus,
  ElementType,
  InitiativeAnswerProp,
  TableCheckpointTemplate,
  UploadListProp,
  InitiativePageTemplate,
  PageStatus,
  CheckpointStatus,
  NewAttachmentStatusOptions,
  CheckpointData,
} from "@rhtp/shared";
import addIconPrimary from "assets/icons/add/icon_add_blue.svg";
import addGray from "assets/icons/add/icon_add_gray.svg";
import { Dropdown, DropdownChangeObject, Label } from "@cmsgov/design-system";
import { useContext, useEffect, useState } from "react";
import { UploadDrawer } from "components/drawers/UploadDrawer";
import { convertDateIsoToLocal, useStore } from "utils";
import { downloadFile, removeFile } from "utils/other/fileUtils";
import {
  checkpointList,
  getCheckpointLabel,
  getStageIdByCheckpointId,
  stageList,
} from "verbiage/checkpoints";
import { ReportAutosaveContext } from "components/report/ReportAutosaveProvider";
import { PageElementProps } from "components/report/Elements";
import { setAnswerInElement } from "utils/state/reportLogic/reportActions";
import { attachmentTableId } from "../../constants";
import { AttachmentCommentDrawer } from "components/drawers/AttachmentCommentDrawer";
import { ResponsiveTable } from "components/tables/ResponsiveTable";
import { ManageDrawer } from "components/drawers/ManageDrawer";
import { StageCheckpointDropdown } from "./attachments/StageCheckpointDropdown";
import { currentPageSelector } from "utils/state/selectors";
import { StatusDropdown } from "./attachments/StatusDropdown";

/** Formatting the the data from the elements into renderable rows for the table */
const buildRows = (
  values: {
    label: string;
    id: string;
    checkpointNumber: string;
    attachments:
      | {
          file: UploadListProp;
          status: AttachmentStatus;
          canDelete: boolean;
        }[]
      | undefined;
  }[]
) => {
  return values.reduce((prev: any[], curr) => {
    const { id, checkpointNumber, label, attachments } = curr;
    const row = {
      id,
      stageNo: checkpointNumber,
      label,
    };
    if (attachments) {
      const copy = [...attachments];
      const { file, status, canDelete } = copy.shift() || {};
      prev.push({
        ...row,
        file: file ?? {},
        status: status ?? "",
        canDelete: canDelete ?? true,
      });
      copy.forEach(({ file, status, canDelete }) =>
        prev.push({
          id,
          stageNo: "",
          label: "",
          completed: undefined,
          file,
          status,
          canDelete: canDelete ?? true,
        })
      );
    } else {
      prev.push(row);
    }
    return prev;
  }, []);
};

const buildTables = (answers: InitiativeAnswerProp[]) => {
  return stageList.map((list) => {
    const { stage, label, checkpoints } = list;
    const values = checkpoints.map((checkpoint) => {
      const files = answers
        .filter((answer) => answer.checkpoint === checkpoint.id)
        .map((upload) => ({
          file: upload.attachment,
          status: upload.status,
          canDelete: upload.canDelete,
        }));
      return {
        label: checkpoint.label,
        id: checkpoint.id,
        attachments: checkpoint.attachable ? files : undefined,
        checkpointNumber: checkpoint.checkpointNumber,
      };
    });
    const rows = buildRows(values);
    return { stage, label, checkpoints, rows };
  });
};

export const TableCheckpoint = (
  props: PageElementProps<TableCheckpointTemplate>
) => {
  const { disabled: formDisabled } = props;
  const { answer } = props.element;
  const [isModalOpen, setModalOpen] = useState<boolean>(false);
  const [isCommentsOpen, setCommentsOpen] = useState<boolean>(false);
  const [isManageOpen, setManageOpen] = useState<boolean>(false);
  const [selectedFiles, setSelectedFiles] = useState<UploadListProp[]>([]);
  const pageId = useStore(currentPageSelector)?.id;
  const { report, setAnswers, user } = useStore();
  const initiative = report?.pages.find(
    (page) => page.id === pageId
  ) as InitiativePageTemplate;
  const disabled = formDisabled || initiative?.status === PageStatus.ABANDONED;
  const { id, state, type: reportType } = report!;
  const { autosave } = useContext(ReportAutosaveContext);

  if (!state || !id || !reportType || !pageId) {
    console.error(
      "Can't retrieve uploads with missing state, report id, type, or page id"
    );
    return;
  }
  const defaultAnswer =
    !answer || answer.length === 0
      ? checkpointList.map((checkpoint) => ({
          id: checkpoint.id,
          status: CheckpointStatus.NO_STATUS,
          modifiedDate: "",
        }))
      : answer;

  //if there is answer on load, we need to build the shape from the checkpoints data
  const [initialDisplayValue, setInitialDisplayValue] =
    useState<CheckpointData[]>(defaultAnswer);

  const [initiativeOptions, setInitiativeOptions] = useState<string[]>([
    pageId,
  ]);
  const [checkpoint, setCheckpoint] = useState("");
  const [status, setStatus] = useState<AttachmentStatus>(
    AttachmentStatus.PENDING_REVIEW
  );
  const [attachments, setAttachments] = useState<InitiativeAnswerProp[]>([]);
  const [files, setFiles] = useState<InitiativeAnswerProp[]>([]);

  //Updates when the report has been updated, so when a file has been added or removed from the table
  useEffect(() => {
    const attachments = report?.pages
      .flatMap((page) => page.elements)
      .find((element) => element?.type === ElementType.AttachmentTable)?.answer;

    const files =
      attachments?.filter((data) => data.initiatives.includes(pageId)) ?? [];

    setFiles(files);
    setAttachments(attachments || []);
  }, [report, isManageOpen]);

  useEffect(() => {
    setInitialDisplayValue(defaultAnswer);
  }, [answer]);

  const formatUploads = (uploads: UploadListProp[]) => {
    setSelectedFiles(uploads);

    return uploads.map((file) => ({
      initiatives: initiativeOptions,
      stage: getStageIdByCheckpointId(checkpoint),
      checkpoint,
      comments: [],
      attachment: file,
      status: status,
      canDelete: true,
    }));
  };

  const deleteFromReport = (file: UploadListProp) => {
    handleFileAddDelete(file.fileId);
    removeFile(reportType, state, id, file);
  };

  const onDropdownHandler = (id: string, status: CheckpointStatus) => {
    const newValue = [...initialDisplayValue];
    const dropdown = newValue.find((value) => value.id === id);
    if (dropdown) {
      dropdown.status = status;
      dropdown.modifiedDate = new Date().toISOString();
      props.updateElement({ answer: newValue });
    }
  };

  const onDrawerClick = (type: string, selectedFile: UploadListProp) => {
    switch (type) {
      case "MANAGE":
        setManageOpen(true);
        break;
      case "COMMENT":
        setCommentsOpen(true);
        break;
      default:
        onClose();
    }
    setSelectedFiles([selectedFile]);
  };

  const handleManageSave = (updatedFiles: InitiativeAnswerProp[]) => {
    writeToAttachmentsTable(() => updatedFiles);
  };

  const handleCommentSave = (data: { answer: InitiativeAnswerProp[] }) => {
    writeToAttachmentsTable(() => data.answer);
  };

  const checkpointDropdownHandler = (
    initiatives: string[],
    checkpoint: string
  ) => {
    setInitiativeOptions(initiatives);
    setCheckpoint(checkpoint);
  };

  const setAttachmentStatus = (status: AttachmentStatus) => {
    setStatus(status);
  };

  const onClose = () => {
    setModalOpen(false);
    setManageOpen(false);
    setCommentsOpen(false);
    setSelectedFiles([]);
    setCheckpoint("");
    setStatus(AttachmentStatus.PENDING_REVIEW);
  };

  const writeToAttachmentsTable = (generateAnswer: (answer: any) => any) => {
    if (!report) return;
    setAnswerInElement<InitiativeAnswerProp[]>(
      report,
      "initiative-attachments",
      attachmentTableId,
      generateAnswer,
      setAnswers
    );
    autosave();
  };

  const handleFileAddDelete = (newValue: UploadListProp[] | string) => {
    //the type of element being passed in determines whether it's an add or remove
    const generateAnswer = (answer: InitiativeAnswerProp[]) => {
      //if it's a string, we're removing a file
      if (typeof newValue === "string") {
        const newAnswer = answer.filter(
          (item) => item.attachment.fileId !== newValue
        );
        return [...newAnswer];
      } else {
        return [...answer, ...formatUploads(newValue)];
      }
    };
    writeToAttachmentsTable(generateAnswer);
  };

  const checkpointStatusOptions = [
    {
      label: "No Status",
      value: CheckpointStatus.NO_STATUS,
      textValue: "no status",
    },
    { label: "Accepted", value: CheckpointStatus.ACCEPTED },
    { label: "Rejected", value: CheckpointStatus.REJECTED },
  ];

  const getRows = (
    rows: {
      id: string;
      stageNo: string;
      label: string;
      file: UploadListProp;
      status: AttachmentStatus;
      canDelete: boolean;
    }[]
  ) => {
    return rows.map((row) => {
      const columnFile = row.file?.name && (
        <>
          <Button
            aria-label={`Download ${row.file.name}`}
            variant="link"
            textAlign="left"
            onClick={() => downloadFile(reportType, state, id, row.file)}
          >
            {row.file.name}
          </Button>
          {"username" in row.file && (
            <Stack fontSize="12px" gap="0">
              <Text color="gray_dark">{row.file.username}</Text>
              <Text color="gray_dark">
                {convertDateIsoToLocal(row.file.uploadedDate!)}
              </Text>
            </Stack>
          )}
        </>
      );

      const columnStatus =
        row.label != "" ? (
          user?.userIsAdmin ? (
            <Dropdown
              name="checkpoint-status"
              label=""
              aria-label={`Checkpoint status for ${row.label}`}
              options={checkpointStatusOptions}
              onChange={(
                event:
                  | DropdownChangeObject
                  | React.ChangeEvent<HTMLInputElement, Element>
              ) =>
                onDropdownHandler(
                  row.id,
                  event.target.value as CheckpointStatus
                )
              }
              value={
                initialDisplayValue.find((value) => value.id === row.id)?.status
              }
            />
          ) : (
            <Text>
              {initialDisplayValue.find((value) => value.id === row.id)?.status}
            </Text>
          )
        ) : (
          ""
        );

      const columnActions = "file" in row && row.file.fileId && (
        <Flex gap=".5rem">
          <Button
            variant="outline"
            onClick={() => onDrawerClick("MANAGE", row.file)}
            aria-label={`Manage file or info for ${row.file.name}`}
          >
            Manage
          </Button>
          <Button
            variant="link"
            onClick={() => onDrawerClick("COMMENT", row.file)}
            aria-label={`Comment on ${row.file.name}`}
            fontWeight="bold"
          >
            Comment
          </Button>
        </Flex>
      );

      return [
        row.stageNo,
        row.label,
        columnStatus,
        row.file ? columnFile : "Not applicable",
        row.status,
        columnActions,
      ];
    });
  };

  //This generates the zebra styling for the table rows when multiple files are tied to a shared checkpoint
  const buildStyle = (
    rows: {
      id: string;
      stageNo: string;
      label: string;
      file: UploadListProp;
      status: AttachmentStatus;
      canDelete: boolean;
    }[]
  ) => {
    const styling = ["white"];
    for (var i = 1; i < rows.length; i++) {
      const prevColor = styling.at(-1)!;
      const nextColor = prevColor == "white" ? "grey" : "white";
      styling.push(rows[i].stageNo == "" ? prevColor : nextColor);
    }
    return styling;
  };

  return (
    <Stack gap="1.25rem" width="100%">
      {buildTables(files).map((table, tableIndex) => (
        <Stack key={`checkpoint-${tableIndex}`} gap="1.25rem">
          <Label>{`Stage ${table.stage}: ${table.label}`}</Label>
          <Button
            aria-label="Upload attachments"
            variant="outline"
            alignSelf="flex-start"
            leftIcon={<Image src={disabled ? addGray : addIconPrimary} />}
            onClick={() => {
              setModalOpen(true);
            }}
            disabled={disabled}
          >
            Upload attachments
          </Button>
          {ResponsiveTable(
            [
              { label: "#" },
              { label: "Checkpoint" },
              { label: "Checkpoint Status" },
              { label: "Attachments" },
              { label: "Attachment Status" },
              { label: "Actions" },
            ],
            getRows(table.rows),
            "metric",
            () => {},
            buildStyle(table.rows)
          )}
        </Stack>
      ))}
      <UploadDrawer
        modalDisclosure={{
          isOpen: isModalOpen,
          onClose: onClose,
        }}
        answer={selectedFiles}
        selections={
          <>
            <StageCheckpointDropdown
              onDropdownHandler={checkpointDropdownHandler}
              answer={{ initiatives: [pageId] }}
            />
            <StatusDropdown
              onChange={setAttachmentStatus}
              status={status}
              statusOptions={NewAttachmentStatusOptions}
            />
          </>
        }
        saveToReport={handleFileAddDelete}
        deleteFromReport={deleteFromReport}
        actionButtonText={"Done"}
        modalHeading={"Upload Initiative Attachments"}
        notification={{ success: getCheckpointLabel(checkpoint) }}
        disabled={!checkpoint}
      />
      <ManageDrawer
        modalDisclosure={{
          isOpen: isManageOpen,
          onClose: onClose,
        }}
        onModalDelete={() => {
          deleteFromReport(selectedFiles[0]);
          onClose();
        }}
        answer={selectedFiles[0]}
        files={attachments}
        onSubmit={handleManageSave}
      ></ManageDrawer>
      <AttachmentCommentDrawer
        modalDisclosure={{
          isOpen: isCommentsOpen,
          onClose: onClose,
        }}
        updateElement={handleCommentSave}
        selectedFile={selectedFiles[0]}
        allFiles={attachments}
      />
    </Stack>
  );
};

export const TableCheckpointExport = (
  element: TableCheckpointTemplate & { initId: string }
) => {
  const { report } = useStore();
  const { answer, initId } = element;

  if (!initId) return;

  const attachments = report?.pages
    .flatMap((page) => page.elements)
    .find((element) => element?.type === ElementType.AttachmentTable)?.answer;

  const files =
    attachments?.filter((data) => data.initiatives.includes(initId)) ?? [];

  const data = buildTables(files);

  const buildRows = (table: {
    stage: number;
    label: string;
    checkpoints: {
      id: string;
      checkpointNumber: string;
      label: string;
      attachable: boolean;
    }[];
    rows: any[];
  }) => {
    return table.rows.map((row) => {
      const checkpointStatus = answer?.find(
        (value) => value.id === row.id
      )?.status;
      return [
        row.stageNo,
        row.label,
        checkpointStatus,
        "file" in row ? (row?.file?.name ?? "No attachment") : "Not applicable",
        row.status,
      ];
    });
  };

  return (
    <Stack gap="2em" key={element.id}>
      {data.map((item) => (
        <Stack gap="2rem" key={item.label}>
          <Heading as="h4" fontSize="16px" fontWeight="bold">
            Stage {item.stage}: {item.label}
          </Heading>
          {ResponsiveTable(
            [
              { label: "#" },
              { label: "Checkpoint" },
              { label: "Checkpoint Status" },
              { label: "Attachments" },
              { label: "Attachment Status" },
            ],
            buildRows(item),
            "pdf",
            () => {},
            item.rows.map((_row, index) =>
              item.rows.at(index + 1) && item.rows.at(index + 1).stageNo == ""
                ? "borderless"
                : ""
            )
          )}
        </Stack>
      ))}
    </Stack>
  );
};
