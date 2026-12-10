import { useEffect, useState } from "react";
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
  postSubmit: () => void;
}

export const SurveyModal = ({ modalDisclosure, postSubmit }: Props) => {
  const [submitting, setSubmitting] = useState(false);
  const { report } = useStore();
  const [displayValue, setDisplayValue] = useState<string[]>([]);

  const initialCheckbox = {
    label:
      "I am open to being contacted by the research and design team for a 30-minute follow-up interview.",
    value: "followup",
    checked: false,
  };
  const [checkbox, setCheckbox] = useState<{
    label: string;
    value: string;
    checked: boolean;
  }>(initialCheckbox);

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

  useEffect(() => {
    setDisplayValue([]);
    setCheckbox(initialCheckbox);
  }, [modalDisclosure.isOpen]);

  const onSubmit = async () => {
    //check to see if at least 1 textbox is filled
    const isOneFilled = displayValue.some(Boolean);

    if (isOneFilled || checkbox.checked) {
      setSubmitting(true);
      await createSurvey({
        reportId: report?.id ?? "",
        responses: [
          ...questions.map((question, index) => ({
            label: question.label,
            answer: displayValue[index] ?? "Not Answered",
          })),
          { label: checkbox.label, answer: checkbox.checked.toString() },
        ],
      });
      setSubmitting(false);
      postSubmit();
    }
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
            key={`feedback-text-${index}`}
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
          id="follow-up-check"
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
    "#follow-up-check__choice--0__label": {
      margin: "0",
      fontWeight: "bold",
    },
  },
};
