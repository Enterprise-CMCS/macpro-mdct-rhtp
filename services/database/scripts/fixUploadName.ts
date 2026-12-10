/*
 * Fixes the safe name of attachments that were copied
 * Updates:
 *  - 'fileId' in the attachment table answer
 *  - 'fileId' in the uploads table
 *  - file name in the s3 bucket
 *
 * Export AWS Credentials first, make sure stage is included
 *
 * export UPLOAD_BUCKET="...."
 * export STAGE="main"
 * npx tsx scripts/fixUploadName.ts
 */
import {
  createDynamoClient,
  putReport,
  scanAndCompileReports,
} from "./utils/dynamo.ts";
import { DeleteCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { createS3Client } from "./utils/s3.ts";
import {
  ElementType,
  StateAbbr,
  UploadStatus,
} from "../../shared/src/types/reports.ts";
import { getSafeName } from "../../shared/src/utils/fileContentValidation.ts";
import { CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

const dynamoClient = createDynamoClient();
const s3Client = createS3Client();
const logPrefix = () => new Date().toISOString() + " | ";
const uploadTableName = `${process.env.STAGE}-uploads`;
const uploadBucketName = `${process.env.UPLOAD_BUCKET}`; // Note this has a stack number pinned on it in each env
const cutoffDate = new Date("November 9, 2026 21:00:00"); // Fix was merged to prod on Nov 9th https://github.com/Enterprise-CMCS/macpro-mdct-rhtp/pull/444
const isLocalStack = process.env.STAGE === "localstack";

async function main() {
  console.info(`${logPrefix()}Correcting copied files to have safe names.`);
  const reports = await scanAndCompileReports(["Q1"], undefined); // get Q1 reports for all states

  for (const record of reports) {
    // only affects Q1 reports copied before the fix merged to prod
    if (record.created < cutoffDate.valueOf()) {
      for (const page of record.pages) {
        // only affects initiative attachments
        if (page.id === "initiative-attachments" && !!page.elements) {
          for (const element of page.elements) {
            if (
              element.type === ElementType.AttachmentTable &&
              !!element.answer
            ) {
              // console.log(element.answer);
              for (const answer of element.answer) {
                // example fileId: "3My6a8JPGqj8w0y6EOKZ0r4zUvN_US RHTP - Data.pdf"
                const oldFileId = answer.attachment.fileId;
                const splitFileId = oldFileId.split("_");
                const fileKsuid = splitFileId[0]; // "3My6a8JPGqj8w0y6EOKZ0r4zUvN"
                const fileName = splitFileId.slice(1).join("_"); // "US RHTP - Data.pdf"
                const friendlyFileName = answer.attachment.name;
                // if safe name is not was what used for fileId
                if (getSafeName(friendlyFileName) !== fileName) {
                  const newFileId = `${fileKsuid}_${getSafeName(friendlyFileName)}`;
                  answer.attachment.fileId = newFileId;
                  // now update uploads table and s3

                  await updateFileDbAndS3(
                    record.state,
                    record.id,
                    oldFileId,
                    newFileId
                  );
                  try {
                    await putReport(record); // save report with updated name after other updates complete
                    console.log("Updated report", record.name);
                    console.log("Updated fileId", newFileId);
                  } catch (error) {
                    throw new Error(
                      `Error updating report ${record.name}. ${error}`
                    );
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

async function updateFileDbAndS3(
  state: StateAbbr,
  reportId: string,
  oldFileId: string,
  newFileId: string
) {
  // update uploads table
  // verify existing record is there
  // since fileId is the sort key we'll need to delete the existing record and create a new one
  const queryResult = await dynamoClient.send(
    new QueryCommand({
      TableName: uploadTableName,
      KeyConditionExpression:
        "uploadedState = :uploadedState AND fileId = :fileId",
      ExpressionAttributeValues: {
        ":uploadedState": state,
        ":fileId": oldFileId,
      },
    })
  );
  if (queryResult.Items?.length != 1) {
    throw new Error(
      `Found unexpected number of results (${queryResult.Count}) for state: ${state} fileId: ${oldFileId}`
    );
  }
  const existingFile = queryResult.Items[0] as UploadData;
  await createNewFileRecordAndDeleteOldFileRecord(existingFile, newFileId);

  // copy to new file in s3
  try {
    await s3Client.send(
      new CopyObjectCommand({
        Bucket: uploadBucketName,
        CopySource: `${uploadBucketName}/RHTP/${state}/${reportId}/${oldFileId}`,
        // localstack needs to reference the bucket in the key but that will fail in deployed envs
        Key: `${isLocalStack ? uploadBucketName : ""}/RHTP/${state}/${reportId}/${newFileId}`,
      })
    );
  } catch (error) {
    throw new Error(
      `Issue creating new s3 file with id ${newFileId}. ${error}`
    );
  }
  try {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: uploadBucketName,
        // localstack needs to reference the bucket in the key but that will fail in deployed envs
        Key: `${isLocalStack ? uploadBucketName : ""}/RHTP/${state}/${reportId}/${oldFileId}`,
      })
    );
  } catch (error) {
    throw new Error(`Issue deleting s3 file with id ${oldFileId}. ${error}`);
  }
}

async function createNewFileRecordAndDeleteOldFileRecord(
  existingFile: UploadData,
  newFileId: string
) {
  const newFileRecord = {
    ...existingFile,
    fileId: newFileId,
  };
  try {
    await dynamoClient.send(
      new PutCommand({
        TableName: uploadTableName,
        Item: newFileRecord,
      })
    );
  } catch (error) {
    throw new Error(
      `Issue creating new db file record ${newFileRecord}. ${error}`
    );
  }

  try {
    await dynamoClient.send(
      new DeleteCommand({
        TableName: uploadTableName,
        Key: {
          uploadedState: existingFile.uploadedState,
          fileId: existingFile.fileId,
        },
      })
    );
  } catch (error) {
    throw new Error(
      `Issue deleting old db file record ${existingFile}. ${error}`
    );
  }
}

interface UploadData {
  fileId: string;
  filename: string;
  filesize: number;
  previousFileId: string;
  previousReportId: string;
  uploadedState: string;
  uploadStatus: UploadStatus;
  uploadedDate: string;
  uploadedUsername: string;
}

main();
