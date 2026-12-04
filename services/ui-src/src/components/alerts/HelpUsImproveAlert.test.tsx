import { render, screen } from "@testing-library/react";
import { HelpUsImproveAlert } from "./HelpUsImproveAlert";
import userEvent from "@testing-library/user-event";

describe("Test HelpUsImproveAlert", () => {
  beforeEach(() => {
    render(<HelpUsImproveAlert />);
  });
  test("renders", () => {
    expect(screen.getByText("Help us improve")).toBeVisible();
    expect(
      screen.getByText("Tell us about your experience using this application.")
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Give us your feedback." })
    ).toBeVisible();
  });
  test("open and close modal", async () => {
    const modalBtn = screen.getByRole("button", {
      name: "Give us your feedback.",
    });
    await userEvent.click(modalBtn);
    expect(
      screen.getByText(
        "Answering these questions is optional. Your feedback helps us make MDCT easier to use for future submissions."
      )
    ).toBeVisible();
    const closeBtn = screen.getByRole("button", { name: "Close" });
    await userEvent.click(closeBtn);
  });
});
