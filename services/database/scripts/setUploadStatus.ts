/*
 * Stamps all uploads with the "complete" uploadStatus.
 * Export AWS Credentials first, then add STAGE.
 *
 * STAGE="dev" npx tsx scripts/setUploadStatus.ts
 */
import { createDynamoClient } from "./utils/dynamo.ts";
import {
  BatchWriteCommand,
  BatchWriteCommandInput,
  paginateScan,
} from "@aws-sdk/lib-dynamodb";

const dynamoClient = createDynamoClient();
const logPrefix = () => new Date().toISOString() + " | ";
const TableName = `${process.env.STAGE}-uploads`;
const MAX_BATCH_SIZE = 5;

async function main() {
  console.info("Beginning Scan of DB Records");
  const uploads = [];
  for await (const record of scanUploads()) {
    record.uploadStatus = "complete";
    uploads.push(record);
  }
  console.info(`${logPrefix()} Scan complete, beginning batch writes."`);

  for await (const batch of createBatches(uploads)) {
    await sendBatch(batch);
  }

  console.info(
    `${logPrefix()} Scan Complete - Total Dynamo Records Written: ${uploads.length}"`
  );
}

/** Find all upload table records */
async function* scanUploads() {
  console.info(`${logPrefix()}Scanning table ${TableName}...`);
  let pageNumber = 0;
  for await (const page of paginateScan(
    { client: dynamoClient },
    { TableName }
  )) {
    pageNumber += 1;
    console.debug(`${logPrefix()}${TableName} page ${pageNumber}...`);
    yield* (page.Items ?? []) as UploadEntry[];
  }
}

/**
 * Collect reports that need to be updated into batches of <= 25 items.
 */
async function* createBatches(uploads: UploadEntry[]) {
  /**
   * Dynamo BatchWriteCommand allows up to 25 items, but also has a size cap.
   * Limiting each batch to 5 items should be safe.
   */
  let batchNumber = 0;
  let currentBatchSize = 0;
  let RequestItems: Record<string, { PutRequest: { Item: any } }[]> = {};

  for (const Item of uploads) {
    RequestItems[TableName] ??= [];
    RequestItems[TableName].push({ PutRequest: { Item } });
    currentBatchSize += 1;

    if (currentBatchSize >= MAX_BATCH_SIZE) {
      batchNumber += 1;
      console.debug(`Saving batch ${batchNumber}...`);

      yield { RequestItems };

      currentBatchSize = 0;
      RequestItems = {};
    }
  }

  if (currentBatchSize > 0) {
    yield { RequestItems };
  }
}

/** Send a BatchWriteCommand containing the given uploads. */
async function sendBatch(params: BatchWriteCommandInput) {
  const command = new BatchWriteCommand(params);
  const response = await dynamoClient.send(command);
  const unprocessedIds = Object.entries(response.UnprocessedItems ?? {}).map(
    ([table, reqs]) =>
      reqs.map((req) => `${table}:${req.PutRequest!.Item!.fileId}`)
  );
  if (unprocessedIds.length > 0) {
    const message = `Batch write failed! The following uploads were not updated: ${unprocessedIds.join(", ")}`;
    throw new Error(message);
  }
}

export type UploadEntry = {
  uploadedState: string;
  fileId: string;
  filename: string;
  filesize: number;
  uploadedDate: string;
  uploadedUsername: string;
  uploadStatus: string | undefined;
};

main();
