import React from "react";
import { VStack } from "@chakra-ui/react";
import {
  HeaderElement,
  SubHeaderElement,
  ParagraphElement,
  AccordionElement,
  ButtonLinkElement,
  DividerElement,
} from "./Elements";
import { assertExhaustive } from "types";
import {
  ElementType,
  isCompleteStatus,
  PageElement,
  ReportStatus,
} from "@rhtp/shared";
import {
  DateField,
  DropdownField,
  RadioField,
  StatusTableElement,
  TextAreaField,
  TextField,
  StatusAlert,
  CheckboxField,
  ListInput,
  TableCheckpoint,
  AccordionGroup,
  InitiativesTable,
  ActionTable,
  AttachmentTable,
  HelpUsImproveAlert,
} from "components";
import { useStore } from "utils";
import { SubmissionParagraph } from "./SubmissionParagraph";
import { ObligatedAndSpentFundsAttachmentElement } from "./ObligatedAndSpentFundsAttachment";
import { AttachmentArea } from "components/fields/AttachmentArea";
import { RequestFeedbackButton } from "./RequestFeedbackButton";

interface Props {
  id: string;
  elements: PageElement[];
  setElements: (elements: PageElement[]) => void;
}

export const Page = ({ id, setElements, elements }: Props) => {
  const { userIsEndUser, userIsAdmin } = useStore().user || {};
  const { report } = useStore();

  const buildElement = (element: PageElement, index: number) => {
    const roleCanEdit =
      "onlyCmsAdminCanEdit" in element && element.onlyCmsAdminCanEdit
        ? userIsAdmin
        : userIsEndUser;

    const statusAllowsEdit =
      !isCompleteStatus(report?.status) ||
      ("cmsAdminCanEditInSubmitted" in element &&
        element.cmsAdminCanEditInSubmitted &&
        userIsAdmin &&
        report?.status === ReportStatus.SUBMITTED);

    const disabled = !roleCanEdit || !statusAllowsEdit;

    const subType = report?.subType;
    const updateElement = (updatedElement: Partial<typeof element>) => {
      setElements([
        ...elements.slice(0, index),
        { ...element, ...updatedElement } as typeof element,
        ...elements.slice(index + 1),
      ]);
    };

    switch (element.type) {
      case ElementType.Header:
        return <HeaderElement {...{ element }} />;
      case ElementType.SubHeader:
        return <SubHeaderElement {...{ element }} />;
      case ElementType.Paragraph:
        return <ParagraphElement {...{ element }} />;
      case ElementType.Textbox:
        return <TextField {...{ updateElement, disabled, element }} />;
      case ElementType.TextAreaField:
        return (
          <TextAreaField {...{ updateElement, disabled, element, subType }} />
        );
      case ElementType.NumberField:
        return <TextField {...{ updateElement, disabled, element }} />;
      case ElementType.Date:
        return <DateField {...{ updateElement, disabled, element }} />;
      case ElementType.Dropdown:
        return <DropdownField {...{ updateElement, disabled, element }} />;
      case ElementType.Accordion:
        return <AccordionElement {...{ disabled, element }} />;
      case ElementType.Radio:
        return <RadioField {...{ updateElement, disabled, element }} />;
      case ElementType.Checkbox:
        return <CheckboxField {...{ updateElement, disabled, element }} />;
      case ElementType.ButtonLink:
        return <ButtonLinkElement {...{ disabled, element }} />;
      case ElementType.StatusTable:
        return <StatusTableElement />;
      case ElementType.StatusAlert:
        return <StatusAlert {...{ element }} />;
      case ElementType.Divider:
        return <DividerElement {...{ element }} />;
      case ElementType.SubmissionParagraph:
        return <SubmissionParagraph />;
      case ElementType.ListInput:
        return <ListInput {...{ updateElement, disabled, element }} />;
      case ElementType.TableCheckpoint:
        return <TableCheckpoint {...{ updateElement, disabled, element }} />;
      case ElementType.ObligatedAndSpentFundsAttachment:
        return (
          <ObligatedAndSpentFundsAttachmentElement
            {...{ updateElement, disabled, element }}
          />
        );
      case ElementType.InitiativesTable:
        return <InitiativesTable {...{ disabled, element }} />;
      case ElementType.AttachmentArea:
        return <AttachmentArea {...{ updateElement, disabled, element }} />;
      case ElementType.AccordionGroup:
        return <AccordionGroup {...{ updateElement, disabled, element }} />;
      case ElementType.ActionTable:
        return <ActionTable {...{ updateElement, disabled, element }} />;
      case ElementType.AttachmentTable:
        return <AttachmentTable {...{ updateElement, disabled, element }} />;
      case ElementType.RequestFeedbackButton:
        return <RequestFeedbackButton />;
      case ElementType.HelpUsImprove:
        return <HelpUsImproveAlert />;
      default:
        assertExhaustive(element);
        return null;
    }
  };

  const composedElements = elements.map((element, index) => {
    const el = buildElement(element, index);
    return <React.Fragment key={`${id}-${index}`}>{el}</React.Fragment>;
  });

  return (
    <VStack alignItems="flex-start" gap="spacer4">
      {composedElements}
    </VStack>
  );
};
