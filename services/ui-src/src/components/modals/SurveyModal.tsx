import { useState } from "react";
import { Modal } from "components";
import { Spinner, Flex } from "@chakra-ui/react";
import { ChoiceList, TextField } from "@cmsgov/design-system";

interface Props {
  modalDisclosure: {
    isOpen: boolean;
    onClose: () => void;
  };
}

export const SurveyModal = ({ modalDisclosure }: Props) => {
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
    setSubmitting(true);
    setSubmitting(false);
  };

  const handleChange = () => {};

  return (
    <Modal
      modalDisclosure={{
        isOpen: modalDisclosure.isOpen,
        onClose: () => {
          modalDisclosure.onClose();
        },
      }}
      content={{
        heading: "Help us improve.",
        subheading:
          "Answering these questions is optional. Your feedback helps us make MDCT easier to use for future submissions.",
        actionButtonText: submitting ? (
          <Spinner size="md" />
        ) : (
          "Submit feedback"
        ),
        closeButtonText: "Cancel",
      }}
      disableConfirm={submitting}
      onConfirmHandler={onSubmit}
    >
      <Flex direction="column" gap="2rem">
        <TextField
          name="worked-well"
          label="What worked well for you today?"
          hint="Tell us about anything that felt smooth, clear, or easy to complete."
        ></TextField>
        <TextField
          name="problems"
          label="What caused problems or slowed you down? (Optional)"
          hint="Mention any confusing instructions, errors, or technical issues you encountered."
        ></TextField>
        <TextField
          name="changes"
          label="What is one change that would improve this submission process? (Optional)"
          hint="Share any ideas you have to make completing or submitting this report easier."
        ></TextField>
        <ChoiceList
          label=""
          name="follow-up-check"
          type="checkbox"
          onChange={handleChange}
          choices={[
            {
              label:
                "I am open to being contacted by the research and design team for a 30-minute follow-up interview. (Optional)",
              value: "Yes",
            },
          ]}
        />
      </Flex>
    </Modal>
  );
};
