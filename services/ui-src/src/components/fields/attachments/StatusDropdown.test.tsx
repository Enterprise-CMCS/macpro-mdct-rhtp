import { MockedFunction } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusDropdownSection } from "./StatusDropdown";
import { AttachmentStatus } from "@rhtp/shared";
import userEvent from "@testing-library/user-event";
import { useStore } from "utils";
import { mockUseStore } from "utils/testing/setupTest";

const mockOnChange = vi.fn();

vi.mock("utils/state/useStore");
window.HTMLElement.prototype.scrollIntoView = vi.fn();
const mockedUseStore = useStore as unknown as MockedFunction<typeof useStore>;
mockedUseStore.mockReturnValue(mockUseStore);

describe("<StatusDropdownSection />", () => {
  beforeEach(() => {
    render(
      <StatusDropdownSection
        status={AttachmentStatus.PENDING_REVIEW}
        onChange={mockOnChange}
      />
    );
  });
  test("StatusDropdownSection renders", () => {
    expect(screen.getByRole("heading", { name: "Status" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Pending Review Status(Optional)" })
    ).toBeInTheDocument();
  });
  test("Test status on change", async () => {
    await userEvent.click(
      screen.getByRole("button", { name: "Pending Review Status(Optional)" })
    );
    expect(
      screen.queryByRole("option", { name: "Needs Revision" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Locked for Scoring" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Pending Review" })
    ).toBeVisible();
    expect(screen.getByRole("option", { name: "Informational" })).toBeVisible();
    expect(screen.getByRole("option", { name: "Archived" })).toBeVisible();

    await userEvent.click(
      screen.getByRole("option", { name: "Informational" })
    );
    expect(mockOnChange).toHaveBeenCalled();
  });
});
