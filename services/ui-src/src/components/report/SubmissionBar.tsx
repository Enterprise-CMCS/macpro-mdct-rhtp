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
import {
  isCompleteStatus,
  Report,
  UserRoles,
  ZipRequestTypes,
} from "@rhtp/shared";
import { ZipModal } from "./ZipModal";
import { getZipFile } from "utils/other/fileUtils";

// if the user is a state user, they must also be the AOR or PIPD based on their email
const userCanSubmit = (report: Report, userEmail: string) => {
  const emailRestrictedSubmission = useFlags()?.emailRestrictedSubmission;
  if (!emailRestrictedSubmission) return true;

  const allowedEmails: string[] = [];
  const generalInformationPage = report.pages.find(
    (page) => page.id === "general-information"
  );
  if (!generalInformationPage) return false;
  const aorEmailField = generalInformationPage.elements?.find(
    (element) => element.id === "aor-email"
  );
  const pipdEmailField = generalInformationPage.elements?.find(
    (element) => element.id === "pipd-email"
  );
  if (aorEmailField && "answer" in aorEmailField && aorEmailField.answer) {
    allowedEmails.push(
      (aorEmailField.answer as string).toLowerCase().replaceAll(".", "")
    );
  }
  if (pipdEmailField && "answer" in pipdEmailField && pipdEmailField.answer) {
    allowedEmails.push(
      (pipdEmailField.answer as string).toLowerCase().replaceAll(".", "")
    );
  }
  return allowedEmails.includes(userEmail.toLowerCase().replaceAll(".", ""));
};

export const SubmissionBar = () => {
  const { report, user, setModalComponent, setModalOpen, updateReport } =
    useStore();
  const [submitting, setSubmitting] = useState<boolean>(false);
  const submittableMetrics = useStore(submittableMetricsSelector);
  const [isZipLoading, setIsZipLoading] = useState(false);
  const [zipError, setZipError] = useState("");

  if (!report || !user) {
    return null;
  }

  const isPdfActive = useFlags()?.viewPdf;
  const isSubmitted = isCompleteStatus(report.status);
  const stateUserCannotSubmit =
    user?.userRole === UserRoles.STATE_USER &&
    !userCanSubmit(report, user.email);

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

  const onZipClose = () => {
    setModalOpen(false);
    setZipError("");
  };

  const getZipClick = async () => {
    onZipClose();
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
      console.error("Error fetching ZIP file:", error);
      setZipError(
        "Error fetching ZIP file. Please try again. Contact the help desk for further assistance."
      );
    }

    setIsZipLoading(false);
  };

  const zipModalContent = ZipModal(onZipClose, getZipClick);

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
          {zipError && (
            <Text paddingTop="1rem" color="error">
              {zipError}
            </Text>
          )}
        </Box>
      </Stack>
      {(user?.userIsEndUser ||
        (user?.userIsAdmin && report.submissionCount >= 1)) &&
        !isSubmitted && (
          <>
            <Divider></Divider>
            {submittableMetrics?.submittable && stateUserCannotSubmit && (
              <Text alignSelf="flex-end" marginTop="spacer1" color="error">
                Only the AOR or PI/PD can submit the report
              </Text>
            )}
            <Button
              marginTop={"spacer1"}
              alignSelf="flex-end"
              onClick={async () => displayModal()}
              disabled={
                !submittableMetrics?.submittable ||
                stateUserCannotSubmit ||
                submitting
              }
            >
              {submitting && <Spinner size="sm" marginRight="spacer2" />}
              {`Submit ${report.type} Report`}
            </Button>
          </>
        )}
    </>
  );
};
