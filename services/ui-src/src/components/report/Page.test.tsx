import { Mock, MockedFunction } from "vitest";
import {
  mockUseReadOnlyUserStore,
  mockUseStore,
} from "utils/testing/setupTest";
import { useNavigate, useParams } from "react-router";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { useStore } from "utils";
import { Page } from "./Page";
import { AlertTypes, ElementType, PageElement } from "@rhtp/shared";

vi.mock("react-router", () => ({
  useNavigate: vi.fn(),
  useParams: vi.fn(),
}));

vi.mock("utils/state/useStore");
const mockedUseStore = useStore as unknown as MockedFunction<typeof useStore>;
mockedUseStore.mockImplementation(
  (selector?: (state: typeof mockUseStore) => unknown) => {
    if (selector) {
      return selector(mockUseStore);
    }
    return mockUseStore;
  }
);

// Mock the more complex elements, let them test themselves
vi.mock("./StatusTable", () => {
  return { StatusTableElement: () => <div>Status Table</div> };
});

const mockNavigate = vi.fn();
(useNavigate as Mock).mockReturnValue(mockNavigate);
(useParams as Mock).mockReturnValue({
  reportType: "exampleReport",
  state: "exampleState",
  reportId: "123",
  pageId: "examplePage",
});

const elements: PageElement[] = [
  {
    type: ElementType.Header,
    id: "",
    text: "My header",
  },
  {
    type: ElementType.SubHeader,
    id: "",
    text: "My subheader",
  },
  {
    type: ElementType.Paragraph,
    id: "",
    text: "Paragraph",
  },
  {
    type: ElementType.Textbox,
    id: "",
    label: "Textbox label",
    required: true,
  },
  {
    type: ElementType.TextAreaField,
    id: "",
    label: "Text area label",
    required: true,
  },
  {
    type: ElementType.NumberField,
    id: "",
    label: "Number label",
    required: true,
  },
  {
    type: ElementType.Date,
    id: "",
    label: "Date label",
    required: true,
    helperText: "This is a date field",
  },
  {
    type: ElementType.Dropdown,
    id: "",
    label: "Dropdown label",
    helperText: "This is a dropdown field",
    required: true,
    options: [{ label: "mock label", value: " mock value" }],
  },
  {
    type: ElementType.Accordion,
    id: "",
    label: "Accordion text",
    value: "Other",
  },
  {
    type: ElementType.Radio,
    id: "",
    label: "Radio label",
    required: true,
    choices: [
      { label: "a", value: "1", checkedChildren: [] },
      { label: "b", value: "2" },
    ],
  },
  {
    type: ElementType.Checkbox,
    id: "",
    label: "Checkbox label",
    required: true,
    choices: [
      { label: "a", value: "1", checkedChildren: [] },
      { label: "b", value: "2" },
    ],
  },
  {
    type: ElementType.ButtonLink,
    to: "report-page-id",
    label: "Button link",
    id: "",
  },
  {
    type: ElementType.StatusTable,
    id: "",
    to: "mock-id",
  },
  {
    type: ElementType.Divider,
    id: "",
  },
  {
    type: ElementType.StatusAlert,
    id: "",
    title: "mock alert title",
    text: "mock alert text",
    status: AlertTypes.ERROR,
  },
  {
    type: ElementType.SubmissionParagraph,
    id: "",
  },
  {
    type: ElementType.AccordionGroup,
    id: "",
    accordions: [],
    required: false,
  },
  {
    type: ElementType.InitiativesTable,
    id: "",
    required: false,
  },
  {
    type: ElementType.AttachmentArea,
    id: "",
    label: "Attachment area label",
    required: true,
  },
  {
    type: ElementType.ListInput,
    fieldLabel: "",
    buttonText: "button",
    id: "id",
    label: "mock label",
    required: false,
  },
  {
    type: ElementType.TableCheckpoint,
    id: "mock-checkpoint-id",
    required: false,
  },
  {
    type: ElementType.HelpUsImprove,
    id: "mock-help-us-improve",
  },
];

const textFieldElement: PageElement[] = [
  {
    type: ElementType.Textbox,
    id: "",
    label: "Textbox label",
    required: true,
  },
  {
    type: ElementType.Radio,
    id: "",
    label: "Radio label",
    required: true,
    choices: [
      { label: "radio choice 1", value: "1", checkedChildren: [] },
      { label: "radio choice 2", value: "2" },
    ],
  },
];

const dateFieldElement: PageElement[] = [
  {
    type: ElementType.Date,
    id: "",
    label: "Date label",
    helperText: "This is a date field",
    required: true,
  },
];

describe("Page Component with state user", () => {
  test.each(elements)("Renders all element types: %p", (element) => {
    const { container } = render(
      <Page id="mock-page" elements={[element]} setElements={vi.fn()} />
    );
    expect(container).not.toBeEmptyDOMElement();
  });

  test("should render and navigate correctly for ButtonLink element", async () => {
    render(
      <Page
        id="mock-page"
        elements={[
          {
            type: ElementType.ButtonLink,
            id: "",
            to: "report-page-id",
            label: "Button link",
          },
        ]}
        setElements={vi.fn()}
      />
    );

    // Button renders
    const button = screen.getByRole("button");
    expect(button).toBeInTheDocument();

    // Navigation
    await userEvent.click(button);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/report/exampleReport/exampleState/123/report-page-id"
    );
  });

  test("should not render if it is passed missing types", () => {
    // Page Element prevents us from doing this with typescript, but the real world may have other plans
    const badObject = { type: "unused element name" };

    const { container } = render(
      <Page
        id="mock-page"
        elements={[badObject as unknown as PageElement]}
        setElements={vi.fn()}
      />
    );
    expect(container).not.toBeEmptyDOMElement();
  });

  test("state user cannot edit when element is only editable by admin", () => {
    const roleLimitedElements = [
      {
        ...textFieldElement[0],
        onlyCmsAdminCanEdit: true,
      },
    ];
    render(
      <Page
        id="mock-page"
        elements={roleLimitedElements}
        setElements={vi.fn()}
      />
    );
    const textField = screen.getByRole("textbox");
    expect(textField).toBeDisabled();
  });
});

describe("Page Component with read only user", () => {
  beforeEach(() => {
    mockedUseStore.mockReturnValue(mockUseReadOnlyUserStore);
  });
  test("text field and radio button should be disabled", () => {
    render(
      <Page id="mock-page" elements={textFieldElement} setElements={vi.fn()} />
    );
    const textField = screen.getByRole("textbox");
    const radioButton = screen.getByLabelText("radio choice 1");
    expect(textField).toBeDisabled();
    expect(radioButton).toBeDisabled();
  });
  test("date field should be disabled", () => {
    render(
      <Page id="mock-page" elements={dateFieldElement} setElements={vi.fn()} />
    );
    const dateField = screen.getByRole("textbox");
    expect(dateField).toBeDisabled();
  });
});
