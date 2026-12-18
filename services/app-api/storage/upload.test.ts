import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import s3Lib from "../libs/s3-lib";
import {
  batchPutUploads,
  createUpload,
  deleteUpload,
  queryUpload,
  queryViewUploads,
  updateUpload,
  updateUploadStatus,
} from "./upload";
import { UploadData, UploadStatus } from "@rhtp/shared";

const mockDynamo = mockClient(DynamoDBDocumentClient);

vi.mock("../libs/s3-lib");

describe("upload storage utils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDynamo.reset();
  });

  test("deleteUpload", async () => {
    const mockDelete = vi.fn();
    mockDynamo.on(DeleteCommand).callsFake(mockDelete);

    await deleteUpload("file-id-1", "AL", "RHTP", "id-123", {});

    expect(s3Lib.deleteObject).toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalled();
  });

  test("updateUpload", async () => {
    const mockUpdate = vi.fn();
    mockDynamo.on(UpdateCommand).callsFake(mockUpdate);

    await updateUpload("AL", "user@email.com", "file-name", "file-id-123", 200);

    expect(mockUpdate).toHaveBeenCalled();
  });

  test("createUpload", async () => {
    const mockUpdate = vi.fn();
    mockDynamo.on(UpdateCommand).callsFake(mockUpdate);

    await createUpload(
      "AL",
      "user@email.com",
      "user@email.com",
      "file-name",
      "file-id-123",
      200
    );

    expect(mockUpdate).toHaveBeenCalled();
  });

  test("updateUploadStatus", async () => {
    const mockUpdate = vi.fn();
    mockDynamo.on(UpdateCommand).callsFake(mockUpdate);

    await updateUploadStatus("AL", "file-name", UploadStatus.COMPLETE);

    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        ExpressionAttributeValues: {
          ":uploadStatus": "complete",
        },
      }),
      expect.any(Function)
    );
  });

  test("batchPutUploads", async () => {
    const mockBatchWrite = vi.fn();
    mockDynamo.on(BatchWriteCommand).callsFake(mockBatchWrite);

    await batchPutUploads([{} as UploadData]);

    expect(mockBatchWrite).toHaveBeenCalled();
  });

  test("queryUpload", async () => {
    const mockQuery = vi.fn();
    mockDynamo.on(QueryCommand).callsFake(mockQuery);

    await queryUpload("file-id-123", "AL");

    expect(mockQuery).toHaveBeenCalled();
  });

  test("queryViewUploads", async () => {
    const mockQuery = vi.fn().mockResolvedValue({
      Items: [],
      LastEvaluatedKey: undefined,
    });
    mockDynamo.on(QueryCommand).callsFake(mockQuery);

    await queryViewUploads("AL", "file-id-123");

    expect(mockQuery).toHaveBeenCalled();
  });
});
