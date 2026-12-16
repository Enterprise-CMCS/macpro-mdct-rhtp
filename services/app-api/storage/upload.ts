import {
  BatchWriteCommand,
  DeleteCommand,
  QueryCommandInput,
  UpdateCommand,
  paginateQuery,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import { collectPageItems, createClient } from "./dynamo/dynamodb-lib";
import s3 from "../libs/s3-lib";
import { UploadStatus, UploadData } from "@rhtp/shared";

const uploadTableName = process.env.UploadsTable!;
const client = createClient();

export const deleteUpload = async (
  decodedFileId: string,
  state: string,
  reportType: string,
  id: string,
  document: Record<string, any>
) => {
  var params = {
    Bucket: process.env.attachmentsBucketName,
    Key: `${reportType}/${state}/${id}/${document.fileId}`,
  };
  await s3.deleteObject(params);

  await client.send(
    new DeleteCommand({
      TableName: uploadTableName,
      Key: {
        uploadedState: state,
        fileId: decodedFileId,
      },
    })
  );
};

// Notably does NOT allow update of upload status
export const updateUpload = async (
  state: string,
  username: string,
  uploadedFileName: string,
  fileId: string,
  uploadedFileSize: number
) => {
  const params = {
    TableName: uploadTableName,
    Key: {
      uploadedState: state,
      fileId: fileId,
    },
    UpdateExpression:
      "SET uploadedUsername = :uploadedUsername, uploadedDate = :uploadedDate, filename = :filename, filesize = :filesize",
    ExpressionAttributeValues: {
      ":uploadedUsername": username,
      ":uploadedDate": new Date().toISOString(),
      ":filename": uploadedFileName,
      ":filesize": uploadedFileSize,
    },
  };

  await client.send(new UpdateCommand(params));
};

export const createUpload = async (
  state: string,
  fullname: string,
  username: string,
  filename: string,
  fileId: string,
  filesize: number,
  fileDate?: string
) => {
  const params = {
    TableName: uploadTableName,
    Key: {
      uploadedState: state,
      fileId: fileId,
    },
    UpdateExpression:
      "SET uploadedUsername = :uploadedUsername, uploadedDate = :uploadedDate, filename = :filename, filesize = :filesize, uploadStatus = :uploadStatus, fullname = :fullname",
    ExpressionAttributeValues: {
      ":fullname": fullname,
      ":uploadedUsername": username,
      ":uploadedDate": fileDate ?? new Date().toISOString(),
      ":filename": filename,
      ":filesize": filesize,
      ":uploadStatus": UploadStatus.PENDING,
    },
  };

  await client.send(new UpdateCommand(params));
};

export const updateUploadStatus = async (
  state: string,
  fileId: string,
  uploadStatus: string
) => {
  const params = {
    TableName: uploadTableName,
    Key: {
      uploadedState: state,
      fileId: fileId,
    },
    UpdateExpression: "SET uploadStatus = :uploadStatus",
    ExpressionAttributeValues: {
      ":uploadStatus": uploadStatus,
    },
  };

  await client.send(new UpdateCommand(params));
};

export const batchPutUploads = async (uploads: UploadData[]) => {
  const BATCH_SIZE = 25;
  for (let i = 0; i < uploads.length; i += BATCH_SIZE) {
    const batch = uploads.slice(i, i + BATCH_SIZE);
    await client.send(
      new BatchWriteCommand({
        RequestItems: {
          [uploadTableName]: batch.map((upload) => ({
            PutRequest: { Item: upload },
          })),
        },
      })
    );
  }
};

export const queryUpload = async (fileId: string, state: string) => {
  const documentParams: QueryCommandInput = {
    TableName: uploadTableName,
    KeyConditionExpression:
      "uploadedState = :uploadedState AND fileId = :fileId",
    ExpressionAttributeValues: {
      ":uploadedState": state,
      ":fileId": fileId,
    },
  };

  return await client.send(new QueryCommand(documentParams));
};

export const queryViewUploads = async (state: string, fileId: string) => {
  const params: QueryCommandInput = {
    TableName: uploadTableName,
    KeyConditionExpression:
      "uploadedState = :state and begins_with(fileId, :fileId)",
    ExpressionAttributeValues: {
      ":state": state,
      ":fileId": fileId,
    },
  };

  const response = paginateQuery({ client }, params);
  const uploads = await collectPageItems(response);

  return uploads as UploadData[];
};
