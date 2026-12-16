import { Box, Heading, Text, VStack, Image } from "@chakra-ui/react";
import React, { useEffect, useRef, useState } from "react";
import {
  acceptedFileTypes,
  AlertTypes,
  getExtension,
  UploadListProp,
  validateFileContentMatchesExtension,
} from "@rhtp/shared";
import {
  deleteUploadedFile,
  recordFileInDatabaseAndGetUploadUrl,
  uploadFileToS3,
} from "utils/api/requestMethods/fileMethods";
import {
  downloadFile,
  getFileWithSafeName,
  uploadListRender,
} from "utils/other/fileUtils";
import { useStore } from "utils";
import { Alert } from "components/alerts/Alert";
import alert from "assets/icons/status/icon_status_alert.svg";

interface Props {
  answer: UploadListProp[];
  saveToReport: (uploads: UploadListProp[]) => void;
  deleteFromReport?: (file: UploadListProp) => void;
  uploadAreaHidden?: boolean;
  multiple?: boolean;
  disabled?: boolean;
  notification?: {
    instruction?: { type: AlertTypes; text: string };
    success?: string;
  };
}

export const UploadArea = ({
  answer,
  saveToReport,
  deleteFromReport,
  uploadAreaHidden = false,
  multiple = true,
  disabled,
  notification,
}: Props) => {
  const fileInputRef: any = useRef(null);
  const { report, user } = useStore();
  const { id, state, type: reportType } = report!;
  const [filesToUpload, setFilesToUpload] = useState<File[]>([]);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [uploadSuccess, setUploadSuccess] = useState<
    {
      fileId: string;
      message: string;
    }[]
  >([]);

  useEffect(() => {
    if (filesToUpload && filesToUpload.length > 0) {
      console.log("files to upload");
      const fetchData = async () =>
        await onUploadFiles().then((response) => {
          setUploadSuccess([
            ...uploadSuccess,
            ...response.map((file) => ({
              fileId: file.fileId,
              message: notification?.success ?? "",
            })),
          ]);
          setFilesToUpload([]);
          saveToReport(response);
        });
      fetchData();
    }
  }, [filesToUpload]);

  const disableUploadArea = () => {
    return (
      (!multiple && (answer.length > 0 || filesToUpload.length > 0)) || disabled
    );
  };

  const handleFileKeyboardEvent = (
    e: React.KeyboardEvent<HTMLLabelElement>
  ) => {
    e.preventDefault();
    if ((e.key !== "Enter" && e.key !== " ") || fileInputRef.current === null)
      return;
    fileInputRef.current.click();
  };

  // prevent spacebar from scrolling the page
  const suppressKeydownEvent = (e: React.KeyboardEvent<HTMLLabelElement>) => {
    e.key === " " ? e.preventDefault() : null;
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const isValidFile = async (file: File) => {
    const fileExtension = getExtension(file.name);
    if (!fileExtension) {
      return false;
    }
    return await validateFileContentMatchesExtension(
      await file.bytes(),
      fileExtension
    );
  };

  const filterFilesAndStartUpload = async (files: File[]) => {
    const filteredFiles: File[] = [];
    for (const file of files) {
      if (file === null) continue;

      const splitName = file.name.split(".");
      if (splitName.at(0)?.trim() === "") {
        setUploadErrors((prevErrors) => [
          ...(prevErrors ?? []),
          `File ${file.name} has an invalid name and was not uploaded`,
        ]);
        continue;
      }
      const isValid = await isValidFile(file);
      if (!isValid) {
        setUploadErrors((prevErrors) => [
          ...(prevErrors ?? []),
          `There is a problem with ${file.name}. Try re-exporting the file from your system and uploading it again. If you still have trouble, contact the help desk.`,
        ]);
        continue;
      }
      filteredFiles.push(file);
    }

    const prevFiles = filesToUpload ?? [];
    setFilesToUpload([...prevFiles, ...filteredFiles]);
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (disableUploadArea()) return;

    const files = [...event.dataTransfer.items]
      .map((item) => item.getAsFile())
      .filter((file) => file != null);

    if (files.length > 1 && !multiple) {
      setUploadErrors(["File is limited to 1"]);
    } else {
      setUploadErrors([]);
      await filterFilesAndStartUpload(files);
    }
  };

  const onFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      await filterFilesAndStartUpload([...event.target.files]);
    }
  };

  const onUploadFiles = async () => {
    const files = filesToUpload ?? [];
    const savedFiles = [];
    for (var i = 0; i < files.length; i++) {
      const displayName = files[i].name;
      const file = getFileWithSafeName(files[i]);
      let createdFileId: string | undefined;
      const uploadedDate = new Date().toISOString();
      try {
        const { presignedUploadUrl, fileId } =
          await recordFileInDatabaseAndGetUploadUrl(
            reportType,
            state,
            id,
            file,
            uploadedDate
          );
        createdFileId = fileId;
        await uploadFileToS3({ presignedUploadUrl }, file);
        savedFiles.push({
          name: displayName,
          fileId: createdFileId,
          size: file.size,
          username: user?.full_name,
          uploadedDate,
        });
      } catch (error) {
        console.error("File upload error", error);
        setUploadErrors((prevErrors) => [
          ...(prevErrors ?? []),
          `File ${file.name} failed to upload`,
        ]);
        if (createdFileId) {
          deleteUploadedFile(reportType, state, id, createdFileId);
        }
      }
    }

    return savedFiles;
  };

  const modifiedAnswer = (answer: UploadListProp[]) => {
    return answer.map((item) => ({
      ...item,
      message: uploadSuccess.find((success) => success.fileId === item.fileId)
        ?.message,
    }));
  };

  const displayUploadStatus = () => {
    return filesToUpload.length > 0 || answer.length > 0;
  };

  return (
    <VStack sx={sx.container} gap="1rem" alignItems="flex-start">
      {!uploadAreaHidden && (
        <>
          <div>
            <Text sx={sx.uploadedLabel} marginBottom="-1rem">
              Select a {multiple ? "file or files" : "file"} to upload
            </Text>
          </div>
          {uploadErrors.length > 0 && (
            <Box>
              {uploadErrors.map((error, index) => (
                <Text
                  sx={sx.uploadErrorLabel}
                  key={`upload-error-${index}`}
                  display="flex"
                >
                  <Image
                    src={alert}
                    alt={"error"}
                    marginRight="0.5rem"
                    width="16px"
                  />
                  {error}
                </Text>
              ))}
            </Box>
          )}
          {notification?.instruction && (
            <Alert
              status={notification.instruction.type}
              title={""}
              showIcon={false}
            >
              {notification.instruction.text}
            </Alert>
          )}
          <Box
            sx={sx.uploadBox}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            width="100%"
            aria-label="file drop area"
            className={disableUploadArea() ? "disabled" : ""}
          >
            <span>
              Drag {multiple ? "files" : "file"} here or
              <label
                id="drop-zone"
                tabIndex={disableUploadArea() ? -1 : 0}
                onKeyDown={suppressKeydownEvent} // prevent spacebar from scrolling page
                onKeyUp={handleFileKeyboardEvent} // open file input window on enter/spacebar press
              >
                Choose from folder
                <input
                  type="file"
                  id="file-input"
                  ref={fileInputRef}
                  multiple={multiple}
                  accept={acceptedFileTypes.join(",")}
                  onChange={onFileChange}
                  disabled={disableUploadArea()}
                />
              </label>
            </span>
          </Box>
        </>
      )}
      {displayUploadStatus() && (
        <>
          <div>
            <Heading as="h2" variant="h3">
              Upload Status
            </Heading>
          </div>
          {filesToUpload.length > 0 &&
            uploadListRender(
              reportType,
              state,
              id,
              filesToUpload ?? [],
              deleteFromReport
            )}
          {answer.length > 0 &&
            uploadListRender(
              reportType,
              state,
              id,
              modifiedAnswer(answer ?? []),
              deleteFromReport,
              downloadFile,
              uploadAreaHidden
            )}
        </>
      )}
    </VStack>
  );
};

const sx = {
  container: {
    h2: {
      margin: "1.5rem 0",
      fontWeight: "700",
    },

    ".ds-c-alert": {
      width: "100%",
    },
  },

  uploadedLabel: {
    fontWeight: "600",
  },

  uploadErrorLabel: {
    color: "error",
    fontSize: "14px",
    marginY: "0.25rem",
  },

  uploadBox: {
    display: "flex",
    flexDir: "column",
    border: "1px dashed #0071bc",
    justifyContent: "center",
    alignItems: "center",
    padding: "2rem",

    span: {
      display: "flex",
      margin: ".50rem",
    },

    label: {
      paddingLeft: ".25rem",
      marginBlock: 0,
      color: "primary",
      textDecoration: "underline",
      fontWeight: "700",
      cursor: "pointer",

      "&:hover": {
        textDecoration: "none",
      },
    },

    "#file-input": {
      display: "none",
    },

    "&.disabled": {
      opacity: "0.4",

      "&, label": {
        cursor: "not-allowed",
      },
    },
  },
};
