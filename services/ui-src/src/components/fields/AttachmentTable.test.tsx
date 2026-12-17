import { MockedFunction } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AttachmentTable } from "components";
import {
  ElementType,
  AttachmentTableTemplate,
  AttachmentStatus,
  InitiativeAnswerProp,
  ReportStatus,
  UserRoles,
} from "@rhtp/shared";
import { useStore } from "utils";
import { testA11y } from "utils/testing/commonTests";
import { removeFile } from "utils/other/fileUtils";

vi.mock("react-router", () => ({
  useParams: vi.fn().mockReturnValue({ pageId: "mock-init-1" }),
}));

vi.mock("utils/state/useStore");
const mockedUseStore = useStore as unknown as MockedFunction<typeof useStore>;

vi.mock("utils/api/requestMethods/fileMethods", () => ({
  uploadFileToS3: vi.fn(),
  recordFileInDatabaseAndGetUploadUrl: vi
    .fn()
    .mockReturnValue({ presignedUploadUrl: "", fileId: "" }),
  getUploadedFiles: vi.fn().mockReturnValue([
    {
      filename: "mock-name",
      fileSize: 100,
      fileId: "mock-id",
      username: "mock mock",
      uploadedDate: "2026-12-01T05:00:00.002Z",
    },
  ]),
}));

vi.mock("utils/other/fileUtils", async (importOriginal) => ({
  ...(await importOriginal()),
  removeFile: vi.fn(),
}));

vi.mock("utils/api/requestMethods/commentMethods", () => ({
  getComments: vi.fn().mockReturnValue([]),
  createComment: () => {},
}));
vi.mock("@rhtp/shared", async (importOriginal) => ({
  ...(await importOriginal()),
  validateFileContentMatchesExtension: vi.fn(() => true),
}));

const mockAttachmentAreaElementEmpty: AttachmentTableTemplate = {
  id: "mock-attachment-area-id",
  type: ElementType.AttachmentTable,
  answer: [],
};

const mockAttachmentAreaElement: AttachmentTableTemplate = {
  id: "mock-attachment-area-id",
  type: ElementType.AttachmentTable,
  answer: [
    {
      attachment: {
        name: "mock-file",
        size: 100,
        fileId: "file-id",
      },
      initiatives: ["mock-init-1"],
      checkpoint: "project-prop-2",
      status: AttachmentStatus.PENDING_REVIEW,
      canDelete: true,
    },
    {
      attachment: {
        name: "mock-file-2",
        size: 100,
        fileId: "file-id",
      },
      initiatives: ["mock-init-1"],
      checkpoint: "early-implementation-1",
      status: AttachmentStatus.LOCKED_FOR_SCORING,
      canDelete: false,
    },
  ],
};

const mockUpdateElement = vi.fn();

const AttachmentTableComponent = (element: AttachmentTableTemplate) => {
  return (
    <AttachmentTable element={element} updateElement={mockUpdateElement} />
  );
};

const mockPng = new File(["0xMockPngData"], "bar.png", { type: "image/png" });

describe("<AttachmentTable />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseStore.mockReturnValue({
      report: {
        id: "mock-report-id",
        type: "RHTP",
        state: "PA",
        status: ReportStatus.IN_PROGRESS,
        pages: [
          {
            id: "mock-init-1",
            initiativeNumber: "123",
            title: "Init Title",
          },
          {
            id: "mock-init-2",
            initiativeNumber: "456",
            title: "Init Title",
          },
        ],
      },
      user: { userIsEndUser: true },
    });
  });
  it("AttachmentTable renders with no attachments", () => {
    render(AttachmentTableComponent(mockAttachmentAreaElementEmpty));
    expect(
      screen.queryAllByRole("button", { name: "Add Attachment" })[0]
    ).toBeVisible();
    expect(
      screen.getByText(
        "No attachments found. Select “Add Attachment” to get started."
      )
    ).toBeVisible();
  });
  it("Mock adding attachment to AttachmentTable", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElementEmpty));
    const addBtn = screen.queryAllByRole("button", {
      name: "Add Attachment",
    })[0];
    await userEvent.click(addBtn);
    await waitFor(() => {
      expect(screen.getByText("Upload Initiative Attachments")).toBeVisible();
    });

    await userEvent.click(screen.getByRole("checkbox", { name: "Select All" }));
    await userEvent.click(
      screen.getByRole("checkbox", { name: "456: Init Title" })
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "Select All" }));
    await userEvent.click(
      screen.getByRole("checkbox", { name: "123: Init Title" })
    );

    const dropdown = screen.getAllByLabelText(
      "Which stage/checkpoint does this attachment apply to?"
    )[0];
    await userEvent.selectOptions(
      dropdown,
      "2.2 Achieve at least one milestone"
    );

    const dropArea = screen.getByLabelText("file drop area");
    fireEvent.drop(dropArea, {
      dataTransfer: { items: [{ getAsFile: () => mockPng }] },
    });

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(
      screen.queryByText("Upload Initiative Attachments")
    ).not.toBeInTheDocument();
    expect(mockUpdateElement).toHaveBeenCalled();
  });
  it("Mock delete and edit disabled for locked file status", async () => {
    const mockLockedFileElement = structuredClone(mockAttachmentAreaElement);
    mockLockedFileElement.answer![0].status =
      AttachmentStatus.LOCKED_FOR_SCORING;
    render(AttachmentTableComponent(mockLockedFileElement));
    const manageBtn = screen.getByRole("button", {
      name: "Manage file or info for mock-file",
    });
    await userEvent.click(manageBtn);

    const deleteBtn = screen.getByRole("button", { name: "Delete attachment" });
    expect(deleteBtn).toBeDisabled();
  });

  it("disables stage/checkpoint editing for non-end-users", async () => {
    mockedUseStore.mockReturnValue({
      report: {
        id: "mock-report-id",
        type: "RHTP",
        state: "PA",
        status: ReportStatus.IN_PROGRESS,
        pages: [
          { id: "mock-init-1", initiativeNumber: "123", title: "Init Title" },
          { id: "mock-init-2", initiativeNumber: "456", title: "Init Title" },
        ],
      },
      user: { userIsEndUser: false, userRole: UserRoles.APPROVER },
    });

    render(AttachmentTableComponent(mockAttachmentAreaElement));
    await userEvent.click(
      screen.getByRole("button", { name: "Manage file or info for mock-file" })
    );

    expect(
      screen.getAllByLabelText(
        "Which stage/checkpoint does this attachment apply to?"
      )[0]
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "123: Init Title" })
    ).toBeDisabled();
  });

  it("requires an initiative and checkpoint before saving", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElement));
    await userEvent.click(
      screen.getByRole("button", { name: "Manage file or info for mock-file" })
    );

    await userEvent.click(
      screen.getByRole("checkbox", { name: "123: Init Title" })
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("requires a checkpoint before saving", async () => {
    const attachment = structuredClone(mockAttachmentAreaElement);
    attachment.answer![0].checkpoint = "";
    render(AttachmentTableComponent(attachment));
    await userEvent.click(
      screen.getByRole("button", { name: "Manage file or info for mock-file" })
    );

    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("makes an attachment non-deletable after a status change", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElement));
    await userEvent.click(
      screen.getByRole("button", { name: "Manage file or info for mock-file" })
    );

    await userEvent.selectOptions(
      screen.getAllByLabelText(/Status/)[0],
      AttachmentStatus.ARCHIVED
    );
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(mockUpdateElement).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: expect.arrayContaining([
          expect.objectContaining({
            status: AttachmentStatus.ARCHIVED,
            canDelete: false,
          }),
        ]),
      })
    );
  });

  it.each([
    [
      "locked attachment",
      ReportStatus.IN_PROGRESS,
      AttachmentStatus.LOCKED_FOR_SCORING,
    ],
    [
      "submitted report",
      ReportStatus.SUBMITTED,
      AttachmentStatus.PENDING_REVIEW,
    ],
  ])(
    "prevents state users editing a %s",
    async (_label, reportStatus, fileStatus) => {
      const report = {
        id: "mock-report-id",
        type: "RHTP",
        state: "PA",
        status: reportStatus,
        pages: [
          { id: "mock-init-1", initiativeNumber: "123", title: "Init Title" },
          { id: "mock-init-2", initiativeNumber: "456", title: "Init Title" },
        ],
      };
      mockedUseStore.mockReturnValue({
        report,
        user: {
          userIsEndUser: true,
          userRole: UserRoles.STATE_USER,
        },
      });
      const attachment = structuredClone(mockAttachmentAreaElement);
      attachment.answer![0].status = fileStatus;

      render(AttachmentTableComponent(attachment));
      await userEvent.click(
        screen.getByRole("button", {
          name: "Manage file or info for mock-file",
        })
      );

      expect(screen.getAllByLabelText(/Status/)[0]).toBeDisabled();
      expect(
        screen.getAllByLabelText(
          "Which stage/checkpoint does this attachment apply to?"
        )[0]
      ).toBeDisabled();
    }
  );

  it.each([
    [ReportStatus.IN_PROGRESS, false],
    [ReportStatus.SUBMITTED, false],
    [ReportStatus.ACCEPTED, true],
  ])("allows admins to edit status in %s", async (reportStatus, disabled) => {
    mockedUseStore.mockReturnValue({
      report: {
        id: "mock-report-id",
        type: "RHTP",
        state: "PA",
        status: reportStatus,
        pages: [
          { id: "mock-init-1", initiativeNumber: "123", title: "Init Title" },
          { id: "mock-init-2", initiativeNumber: "456", title: "Init Title" },
        ],
      },
      user: {
        userIsAdmin: true,
        userIsEndUser: false,
        userRole: UserRoles.APPROVER,
      },
    });

    render(AttachmentTableComponent(mockAttachmentAreaElement));
    await userEvent.click(
      screen.getByRole("button", { name: "Manage file or info for mock-file" })
    );

    expect(screen.getAllByLabelText(/Status/)[0]).toHaveProperty(
      "disabled",
      disabled
    );
  });

  it("Mock on remove file call", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElement));
    const manageBtn = screen.getByRole("button", {
      name: "Manage file or info for mock-file",
    });
    await userEvent.click(manageBtn);

    const deleteBtn = screen.getByRole("button", { name: "Delete attachment" });
    await userEvent.click(deleteBtn);

    expect(vi.mocked(removeFile)).toHaveBeenCalled();
    expect(mockUpdateElement).toHaveBeenCalled();
  });

  it("Mock edit call", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElement));
    const editBtn = screen.getByRole("button", {
      name: "Manage file or info for mock-file",
    });
    await userEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByText("Manage Attachment")).toBeVisible();
    });

    const dropdown = screen.getAllByLabelText(
      "Which stage/checkpoint does this attachment apply to?"
    )[0];
    await userEvent.selectOptions(
      dropdown,
      "2.2 Achieve at least one milestone"
    );

    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockUpdateElement).toHaveBeenCalled();
  });

  it("Mock open and close of comment drawer", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElement));
    const commentBtn = screen.getByRole("button", {
      name: "Comment on mock-file",
    });
    await userEvent.click(commentBtn);
    expect(screen.getByText("Add comment to attachment")).toBeInTheDocument();
    const closeBtn = screen.getAllByRole("button", {
      name: "Close",
    });
    await userEvent.click(closeBtn[0]);
    expect(
      screen.queryByText("Add comment to attachment")
    ).not.toBeInTheDocument();
  });

  it("Verify that editing sets the status to Pending", async () => {
    const existingAttachment = mockAttachmentAreaElement
      .answer?.[0] as InitiativeAnswerProp;

    render(
      AttachmentTableComponent({
        ...mockAttachmentAreaElement,
        answer: [
          {
            ...existingAttachment,
            status: AttachmentStatus.NEEDS_REVISION,
          },
        ],
      })
    );
    expect(
      screen.queryByText(AttachmentStatus.NEEDS_REVISION)
    ).toBeInTheDocument();

    const editBtn = screen.getByRole("button", {
      name: "Manage file or info for mock-file",
    });
    await userEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByText("Manage Attachment")).toBeVisible();
    });

    const dropdown = screen.getAllByLabelText(
      "Which stage/checkpoint does this attachment apply to?"
    )[0];
    await userEvent.selectOptions(
      dropdown,
      "2.2 Achieve at least one milestone"
    );

    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mockUpdateElement).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: expect.arrayContaining([
          expect.objectContaining({
            status: AttachmentStatus.NEEDS_REVISION,
          }),
        ]),
      })
    );
  });

  it("Test AttachmentTable column sorting", async () => {
    render(AttachmentTableComponent(mockAttachmentAreaElement));

    const sortResult = async (
      sort: string,
      columns: number[],
      results: string[]
    ) => {
      const content = screen.getAllByRole("cell");
      const sortBtn = screen.getByRole("button", { name: sort });
      await userEvent.click(sortBtn);
      expect([
        content[columns[0]].textContent,
        content[columns[1]].textContent,
      ]).toStrictEqual(results);
      await userEvent.click(sortBtn);
      expect([
        content[columns[0]].textContent,
        content[columns[1]].textContent,
      ]).toStrictEqual(results.toReversed());
    };

    await sortResult("Attachment name", [0, 5], ["mock-file", "mock-file-2"]);
    await sortResult("Initiatives", [1, 6], ["#123", "#123"]);
    await sortResult(
      "Checkpoint",
      [2, 7],
      ["1.2 Launch initiative", "2.1 Continue initiative activities"]
    );
    await sortResult(
      "Status",
      [3, 8],
      ["Locked for Scoring", "Pending Review"]
    );
  });

  testA11y(AttachmentTableComponent(mockAttachmentAreaElement));
});
