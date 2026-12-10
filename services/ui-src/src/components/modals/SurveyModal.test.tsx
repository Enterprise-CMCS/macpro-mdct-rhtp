import { render, screen, waitFor } from "@testing-library/react";
import { SurveyModal } from "./SurveyModal";
import userEvent from "@testing-library/user-event";

const mockClose = vi.fn();
const mockCreateSurvey = vi.fn();
const mockPostSubmit = vi.fn();

vi.mock("utils/api/requestMethods/survey", () => ({
  createSurvey: () => {
    mockCreateSurvey();
  },
}));

describe("Test SurveyModal", () => {
  beforeEach(async () => {
    render(
      <SurveyModal
        modalDisclosure={{
          isOpen: true,
          onClose: mockClose,
        }}
        postSubmit={mockPostSubmit}
      />
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Close" })).toBeVisible();
    });
  });
  test("SurveyModal renders", () => {
    expect(screen.getByText("Help us improve.")).toBeVisible();
    expect(
      screen.getByText(
        "Answering these questions is optional. Your feedback helps us make MDCT easier to use for future submissions."
      )
    ).toBeVisible();
    expect(
      screen.getByRole("textbox", {
        name: "What worked well for you today?(Optional)",
      })
    ).toBeVisible();
    expect(
      screen.getByRole("textbox", {
        name: "What caused problems or slowed you down?(Optional)",
      })
    ).toBeVisible();
    expect(
      screen.getByRole("textbox", {
        name: "What is one change that would improve this submission process?(Optional)",
      })
    ).toBeVisible();
    expect(
      screen.getByRole("checkbox", {
        name: "I am open to being contacted by the research and design team for a 30-minute follow-up interview.(Optional)",
      })
    ).toBeVisible();
  });
  test("Fill and submit modal", async () => {
    const textboxes = screen.getAllByRole("textbox");
    for (const textbox of textboxes) {
      await userEvent.type(textbox, "mock text");
    }
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "I am open to being contacted by the research and design team for a 30-minute follow-up interview.(Optional)",
      })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Submit feedback" })
    );
    expect(mockCreateSurvey).toHaveBeenCalled();
    expect(mockPostSubmit).toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(mockClose).toHaveBeenCalled();
  });
});
