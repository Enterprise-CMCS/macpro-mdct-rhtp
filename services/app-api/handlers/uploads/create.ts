import { handler } from "../../libs/handler-lib";
import s3 from "../../libs/s3-lib";
import { fixLocalstackUrl } from "../../libs/localstack";
import { parseFileUploadDownloadParameters } from "../../libs/param-lib";
import { ok } from "../../libs/response-lib";
import { createUpload as createUploadS3 } from "../../storage/upload";
import KSUID from "ksuid";
import { UploadFileData } from "@rhtp/shared";

export const createUpload = handler(
  parseFileUploadDownloadParameters,
  async (request) => {
    const { user, body } = request;
    const { state, reportType, id: reportId } = request.parameters;
    // Format Info
    const { uploadedFileName, uploadedFileSize, uploadedFileDate } =
      body as UploadFileData;

    const username = user.email ?? "";
    const fileId = `${KSUID.randomSync().string}_${uploadedFileName}`;

    await createUploadS3(
      state,
      user.fullName,
      username,
      uploadedFileName,
      fileId,
      uploadedFileSize,
      uploadedFileDate
    );

    // Pre-sign url
    let psurl = await s3.createPresignedPost({
      Bucket: process.env.attachmentsBucketName,
      Key: `${reportType}/${state}/${reportId}/${fileId}`,
    });
    psurl = fixLocalstackUrl(psurl);
    return ok({ psurl, fileId });
  }
);
