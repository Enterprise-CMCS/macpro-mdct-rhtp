import { useState } from "react";
import { Modal } from "components";
import { Spinner, Flex } from "@chakra-ui/react";
import { ChoiceList, TextField } from "@cmsgov/design-system";
import { createSurvey } from "utils/api/requestMethods/survey";
import { optionalTag, useStore } from "utils";

interface Props {
  modalDisclosure: {
    isOpen: boolean;
    onClose: () => void;
  };
}

export const SurveyModal = ({ modalDisclosure }: Props) => {
  const [submitting, setSubmitting] = useState(false);
  const { report } = useStore();
  const [displayValue, setDisplayValue] = useState<string[]>([]);
  const [checkbox, setCheckbox] = useState<{
    label: string;
    value: string;
    checked: boolean;
  }>({
    label:
      "I am open to being contacted by the research and design team for a 30-minute follow-up interview.",
    value: "followup",
    checked: false,
  });

  const questions = [
    {
      label: "What worked well for you today?",
      hint: "Tell us about anything that felt smooth, clear, or easy to complete.",
    },
    {
      label: "What caused problems or slowed you down?",
      hint: "Mention any confusing instructions, errors, or technical issues you encountered.",
    },
    {
      label: "What is one change that would improve this submission process?",
      hint: "Share any ideas you have to make completing or submitting this report easier.",
    },
  ];

  const onSubmit = async () => {
    //check to see if there's any answers filled

    setSubmitting(true);
    await createSurvey({
      reportId: report?.id ?? "",
      responses: [
        ...questions.map((question, index) => ({
          label: question.label,
          answer: displayValue[index] ?? "",
        })),
        { label: checkbox.label, answer: checkbox.checked.toString() },
      ],
    });
    setSubmitting(false);
    modalDisclosure.onClose();
  };

  const onTextChange = (
    evt: React.ChangeEvent<HTMLInputElement>,
    index: number
  ) => {
    const { value } = evt.target;
    const newValues = [...displayValue];
    newValues[index] = value;
    setDisplayValue(newValues);
  };

  const onCheckboxChange = (_evt: React.ChangeEvent<HTMLInputElement>) => {
    setCheckbox({ ...checkbox, checked: !checkbox.checked });
  };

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
      <Flex direction="column" gap="2rem" sx={sx.container}>
        {questions.map((question, index) => (
          <TextField
            name={question.label}
            label={optionalTag({ label: question.label, required: false })}
            hint={question.hint}
            onChange={(evt) => onTextChange(evt, index)}
            value={displayValue?.[index] ?? ""}
            multiline
            rows={3}
          />
        ))}
        <ChoiceList
          label=""
          name="follow-up-check"
          type="checkbox"
          onChange={onCheckboxChange}
          choices={[
            {
              ...checkbox,
              label: optionalTag({ label: checkbox.label, required: false }),
            },
          ]}
        />
      </Flex>
    </Modal>
  );
};

const sx = {
  container: {
    ".ds-c-label": { fontWeight: "bold" },
  },
};
