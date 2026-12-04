import { useState } from "react";
import { useFlags } from "launchdarkly-react-client-sdk";
import { Link as RouterLink } from "react-router";
import {
  Stack,
  Box,
  Button,
  Spinner,
  Image,
  Flex,
  Heading,
  Text,
  Divider,
} from "@chakra-ui/react";
import { submittableMetricsSelector } from "utils/state/selectors";
import { submitReport, useStore, reportBasePath } from "utils";
import { SubmitReportModal } from "./SubmitReportModal";
import lookupIconPrimary from "assets/icons/search/icon_search_primary.svg";
import whitePDFPrimary from "assets/icons/pdf/icon_pdf_white.svg";
import { isCompleteStatus, ZipRequestTypes } from "@rhtp/shared";
import { ZipModal } from "./ZipModal";
import { getZipFile } from "utils/other/fileUtils";

export const SubmissionBar = () => {
  const { report, user, setModalComponent, setModalOpen, updateReport } =
    useStore();
  const [submitting, setSubmitting] = useState<boolean>(false);
  const submittableMetrics = useStore(submittableMetricsSelector);
  const [isZipLoading, setIsZipLoading] = useState(false);

  if (!report) {
    return null;
  }

  const isPdfActive = useFlags()?.viewPdf;
  const isSubmitted = isCompleteStatus(report.status);

  const onSubmit = async () => {
    setModalOpen(false);
    setSubmitting(true);
    const submittedReport = await submitReport(report);
    updateReport(submittedReport);
    setSubmitting(false);
  };

  const modal = SubmitReportModal(
    () => setModalOpen(false),
    onSubmit,
    report.type!
  );

  const displayModal = () => {
    setModalComponent(modal, "Are you sure you want to submit?");
  };

  const getZipClick = async () => {
    setModalOpen(false);
    setIsZipLoading(true);
    try {
      const body = {
        type: ZipRequestTypes.REPORT,
        report: {
          reportType: report.type,
          state: report.state,
          id: report.id,
        },
      };
      await getZipFile(body);
    } catch (error) {
      // TODO: better visual handing of this error for client?
      // or not, because the timeout is 15 minutes
      console.error("Error fetching ZIP file:", error);
    }

    setIsZipLoading(false);
  };

  const zipModalContent = ZipModal(() => setModalOpen(false), getZipClick);

  const zipModal = () => {
    setModalComponent(zipModalContent, "Zip Attachment Files");
  };

  return (
    <>
      <Stack
        direction="row"
        width="100%"
        display="flex"
        justifyContent="space-between"
        marginY={5}
      >
        <Box>
          <Heading as="h2" fontWeight={"bold"}>
            Post Submission Activities
          </Heading>
          <Text paddingY={"1rem"}>
            After submitting your report, download the PDF copy of the report
            and the ZIP file of attachments as needed for record-keeping.
          </Text>
          {isPdfActive && (
            <Button
              as={RouterLink}
              to={reportBasePath(report) + "/export"}
              target="_blank"
              colorScheme="blue"
              variant={isSubmitted ? "primary" : "outline"}
              marginRight="spacer4"
              leftIcon={
                <Image
                  src={isSubmitted ? whitePDFPrimary : lookupIconPrimary}
                />
              }
            >
              {isSubmitted ? "Download" : "Review"} PDF
            </Button>
          )}
          <Button
            colorScheme="blue"
            variant={isSubmitted ? "outline" : "link"}
            fontWeight="bold"
            onClick={async () => zipModal()}
            disabled={isZipLoading}
          >
            {isZipLoading && (
              <Flex justify="center">
                <Spinner size="md" marginRight="spacer2" />
              </Flex>
            )}
            ZIP Attachment Files
          </Button>
        </Box>
      </Stack>
      {(user?.userIsEndUser ||
        (user?.userIsAdmin && report.submissionCount >= 1)) &&
        !isSubmitted && (
          <>
            <Divider></Divider>
            <Button
              marginTop={"2rem"}
              alignSelf="flex-end"
              onClick={async () => displayModal()}
              disabled={!submittableMetrics?.submittable || submitting}
            >
              {submitting && <Spinner size="sm" marginRight="spacer2" />}
              {`Submit ${report.type} Report`}
            </Button>
          </>
        )}
    </>
  );
};
