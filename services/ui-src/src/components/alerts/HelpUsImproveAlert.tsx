import { Button, Stack, Text } from "@chakra-ui/react";
import { Alert } from "./Alert";
import { useState } from "react";
import { SurveyModal } from "components/modals/SurveyModal";
import { AlertTypes } from "@rhtp/shared";

export const HelpUsImproveAlert = () => {
  const [modalOpen, useModalOpen] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);

  const postSubmit = () => {
    setSubmitted(true);
  };

  return (
    <>
      {submitted ? (
        <Alert
          title="Feedback submitted"
          status={AlertTypes.SUCCESS}
          children={
            <Text>Thank you for helping us improve this experience.</Text>
          }
        ></Alert>
      ) : (
        <Alert
          title="Help us improve"
          children={
            <Stack alignItems="flex-start">
              <Text>Tell us about your experience using this application.</Text>
              <Button
                onClick={() => {
                  useModalOpen(true);
                }}
                variant="link"
              >
                Give us your feedback.
              </Button>
            </Stack>
          }
        ></Alert>
      )}
      <SurveyModal
        modalDisclosure={{
          isOpen: modalOpen,
          onClose: () => {
            useModalOpen(false);
          },
        }}
        postSubmit={postSubmit}
      ></SurveyModal>
    </>
  );
};
