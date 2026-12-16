import {
  Image,
  Button,
  List,
  ListItem,
  Text,
  VStack,
  Progress,
  HStack,
} from "@chakra-ui/react";
import {
  deleteUploadedFile,
  getFileDownloadUrl,
  getZipPresignedUrl,
} from "../api/requestMethods/fileMethods";
import cancelIcon from "assets/icons/cancel/icon_cancel_primary.svg";
import cancelIconGray from "assets/icons/cancel/icon_cancel_gray.svg";
import successIcon from "assets/icons/status/icon_status_check.svg";
import DOMPurify from "dompurify";
import { bytesToKiloBytes, parseHtml } from "./parsing";
import {
  getSafeName,
  ReportType,
  UploadListProp,
  ZipRequestBody,
} from "@rhtp/shared";
import { convertDateIsoToLocal } from "utils";

export const getFileWithSafeName = (file: File) => {
  const newName = getSafeName(file.name);

  return new File([file], newName, {
    type: file.type,
    lastModified: file.lastModified,
  });
};

export const downloadFile = async (
  reportType: ReportType,
  state: string,
  id: string,
  file: UploadListProp
) => {
  const fileLink = await getFileDownloadUrl(reportType, state, id, file.fileId);
  const sanitizeLink = DOMPurify.sanitize(fileLink);
  window.open(sanitizeLink);
};

export const getZipFile = async (body: ZipRequestBody) => {
  const fileLink = await getZipPresignedUrl(body);
  const sanitizeLink = DOMPurify.sanitize(fileLink);

  const link = document.createElement("a");
  link.href = sanitizeLink;
  link.click();
};

export const removeFile = async (
  reportType: ReportType,
  state: string,
  id: string,
  file: File | UploadListProp
) => {
  if (!("fileId" in file)) return;
  return deleteUploadedFile(reportType, state, id, file.fileId);
};

export const uploadListRender = (
  reportType: ReportType,
  state: string,
  id: string,
  files: File[] | UploadListProp[] | (UploadListProp & { message?: string })[],
  onRemove?: Function,
  onClick?: Function,
  disabled?: boolean
) => {
  return (
    <List variant="upload" mb="spacer3">
      {files?.map((file, fileIdx) => (
        <ListItem key={`${file.name}.${fileIdx}`}>
          <VStack width="100%">
            <HStack width="100%" justifyContent="space-between">
              <VStack alignItems="flex-start">
                {"label" in file && <Text fontWeight="bold">{file.label}</Text>}
                {!onClick ? (
                  <Text>{file.name}</Text>
                ) : (
                  <Button
                    variant="link"
                    onClick={() => onClick(reportType, state, id, file)}
                    textAlign="left"
                  >
                    {file.name}
                  </Button>
                )}
                <Text fontSize="14px">{bytesToKiloBytes(file.size)} KB</Text>
                {"username" in file && (
                  <Text fontSize="14px" color="gray_dark">
                    Uploaded by · {file.username} ·{" "}
                    {convertDateIsoToLocal(file.uploadedDate!)}
                  </Text>
                )}
                {"message" in file && file.message && (
                  <span className="successMsg">
                    <Image src={successIcon} />
                    Uploaded to: {parseHtml(file.message)}
                  </span>
                )}
              </VStack>
              {onRemove && (
                <Button
                  variant="unstyled"
                  aria-label={`delete ${file.name}`}
                  onClick={() => onRemove(file)}
                  rightIcon={
                    <Image
                      src={disabled ? cancelIconGray : cancelIcon}
                      alt="Remove"
                    />
                  }
                  disabled={disabled}
                />
              )}
            </HStack>
            {!onClick && (
              <Progress className="progress" size="lg" isIndeterminate />
            )}
          </VStack>
        </ListItem>
      ))}
    </List>
  );
};
