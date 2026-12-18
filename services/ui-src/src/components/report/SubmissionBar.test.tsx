import { submitReport, useStore } from "utils";
import { MockedFunction } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { SubmissionBar } from "./SubmissionBar";
import { mockStateUserStore } from "utils/testing/setupTest";
import userEvent from "@testing-library/user-event";
import { useFlags } from "launchdarkly-react-client-sdk";

vi.mock("utils/state/useStore");
const mockedUseStore = useStore as unknown as MockedFunction<typeof useStore>;
const mockSetModalComponent = vi.fn();
const mockSetModalOpen = vi.fn();
const getReportZipFile = vi.fn();

const mockNavigate = vi.fn();
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => mockNavigate,
}));

vi.mock("utils/other/fileUtils", () => ({
  getReportZipFile: () => getReportZipFile,
}));

vi.mock("utils/api/requestMethods/report");
const mockSubmitReport = vi.mocked(submitReport);

vi.mock("launchdarkly-react-client-sdk");
const mockFlags = vi.mocked(useFlags);

const report = {
  id: "mock-report-id",
  type: "RHTP",
  state: "PA",
  pages: [
    {
      id: "general-information",
    },
  ],
};

describe("SubmissionBar", () => {
  test("admin cant submit report prior to first submission", () => {
    mockedUseStore.mockImplementation(
      (selector?: Parameters<typeof useStore>[0]) => {
        if (selector) {
          return {
            submittable: true,
          };
        }
        return {
          ...mockStateUserStore,
          user: {
            ...mockStateUserStore.user,
            userIsEndUser: false,
            userIsAdmin: true,
          },
          report,
          setModalComponent: mockSetModalComponent,
          setModalOpen: mockSetModalOpen,
        };
      }
    );

    render(<SubmissionBar />);

    expect(
      screen.queryByRole("button", { name: "Submit RHTP Report" })
    ).not.toBeInTheDocument();
  });

  test("admin can submit report after first submission", () => {
    mockedUseStore.mockImplementation(
      (selector?: Parameters<typeof useStore>[0]) => {
        if (selector) {
          return {
            submittable: true,
          };
        }
        return {
          ...mockStateUserStore,
          user: {
            ...mockStateUserStore.user,
            userIsEndUser: false,
            userIsAdmin: true,
          },
          report: {
            ...report,
            submissionCount: 1,
          },
          setModalComponent: mockSetModalComponent,
          setModalOpen: mockSetModalOpen,
        };
      }
    );

    render(<SubmissionBar />);

    expect(
      screen.getByRole("button", { name: "Submit RHTP Report" })
    ).toBeVisible();
  });

  describe("Submission is enabled", () => {
    beforeEach(() => {
      vi.clearAllMocks();

      mockedUseStore.mockImplementation(
        (selector?: Parameters<typeof useStore>[0]) => {
          if (selector) {
            return {
              submittable: true,
            };
          }
          return {
            ...mockStateUserStore,
            report,
            setModalComponent: mockSetModalComponent,
            setModalOpen: mockSetModalOpen,
          };
        }
      );
      render(<SubmissionBar />);
    });
    test("SubmissionBar renders", () => {
      expect(
        screen.getByRole("button", { name: "ZIP Attachment Files" })
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: "Submit RHTP Report" })
      ).toBeVisible();
    });
    test("Click Submit Report", async () => {
      const submitBtn = screen.getByRole("button", {
        name: "Submit RHTP Report",
      });
      await userEvent.click(submitBtn);
      waitFor(() => {
        expect(mockSetModalOpen).toHaveBeenCalled();
      });
    });
    test("Click Zip Files", async () => {
      const zipFilesBtn = screen.getByRole("button", {
        name: "ZIP Attachment Files",
      });
      await userEvent.click(zipFilesBtn);
      waitFor(() => {
        expect(getReportZipFile).toHaveBeenCalled();
      });
    });
    test("Shows error when zip fails", async () => {
      getReportZipFile.mockThrowOnce("error");
      const zipFilesBtn = screen.getByRole("button", {
        name: "ZIP Attachment Files",
      });
      await userEvent.click(zipFilesBtn);
      waitFor(() => {
        expect(getReportZipFile).toThrow("error");
      });
    });
  });

  describe("Submission", () => {
    beforeEach(() => {
      vi.clearAllMocks();

      mockedUseStore.mockImplementation(
        (selector?: Parameters<typeof useStore>[0]) => {
          if (selector) {
            return {
              submittable: true,
            };
          }
          return {
            ...mockStateUserStore,
            report,
            setModalComponent: mockSetModalComponent,
            setModalOpen: mockSetModalOpen,
          };
        }
      );
    });
    test("State user can submit report when no email restrictions", async () => {
      mockFlags.mockReturnValue({
        emailRestrictedSubmission: false,
      });
      render(<SubmissionBar />);
      const submitBtn = screen.getByRole("button", {
        name: "Submit RHTP Report",
      });
      expect(submitBtn).toBeEnabled();
      await userEvent.click(submitBtn);
      waitFor(() => {
        expect(mockSetModalOpen).toHaveBeenCalled();
      });
      const submitModalButton = screen.getByRole("button", {
        name: "Submit RHTP Report",
      });
      await userEvent.click(submitModalButton);
      waitFor(() => {
        expect(mockSubmitReport).toHaveBeenCalledTimes(1);
      });
    });
    test("State user cannot submit report when email restrictions enabled and email does not match", async () => {
      const reportWithAnswers = {
        ...report,
        pages: [
          {
            id: "general-information",
            elements: [
              {
                id: "aor-email",
                answer: "not-a-match@email.com",
              },
              {
                id: "pipd-email",
                answer: "not-a-match@email.com",
              },
            ],
          },
        ],
      };
      mockedUseStore.mockImplementation(
        (selector?: Parameters<typeof useStore>[0]) => {
          if (selector) {
            return {
              submittable: true,
            };
          }
          return {
            ...mockStateUserStore,
            report: reportWithAnswers,
            setModalComponent: mockSetModalComponent,
            setModalOpen: mockSetModalOpen,
          };
        }
      );
      mockFlags.mockReturnValue({
        emailRestrictedSubmission: true,
      });
      render(<SubmissionBar />);
      const submitBtn = screen.getByRole("button", {
        name: "Submit RHTP Report",
      });
      expect(submitBtn).toBeDisabled();
    });

    test("State user can submit report when email restrictions enabled and email matches (allows discrepancy in capitalization and punctuation)", async () => {
      const reportWithAnswers = {
        ...report,
        pages: [
          {
            id: "general-information",
            elements: [
              {
                id: "aor-email",
                answer: "State.User@test.com",
              },
              {
                id: "pipd-email",
                answer: "not-a-match@email.com",
              },
            ],
          },
        ],
      };
      mockedUseStore.mockImplementation(
        (selector?: Parameters<typeof useStore>[0]) => {
          if (selector) {
            return {
              submittable: true,
            };
          }
          return {
            ...mockStateUserStore,
            report: reportWithAnswers,
            setModalComponent: mockSetModalComponent,
            setModalOpen: mockSetModalOpen,
          };
        }
      );
      mockFlags.mockReturnValue({
        emailRestrictedSubmission: true,
      });
      render(<SubmissionBar />);
      const submitBtn = screen.getByRole("button", {
        name: "Submit RHTP Report",
      });
      expect(submitBtn).toBeEnabled();
      await userEvent.click(submitBtn);
      waitFor(() => {
        expect(mockSetModalOpen).toHaveBeenCalled();
      });
      const submitModalButton = screen.getByRole("button", {
        name: "Submit RHTP Report",
      });
      await userEvent.click(submitModalButton);
      waitFor(() => {
        expect(mockSubmitReport).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("Submission is disabled", () => {
    beforeEach(() => {
      vi.clearAllMocks();

      mockedUseStore.mockImplementation(
        (selector?: Parameters<typeof useStore>[0]) => {
          if (selector) {
            return {
              submittable: false,
            };
          }
          return {
            ...mockStateUserStore,
            report,
            setModalComponent: mockSetModalComponent,
          };
        }
      );
    });
    test("should disable the submit button when submittable is false", () => {
      render(<SubmissionBar />);
      expect(
        screen.getByRole("button", { name: "Submit RHTP Report" })
      ).toBeDisabled();
    });
  });
});
