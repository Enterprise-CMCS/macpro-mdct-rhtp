import { test, expect } from "./fixtures/report-fixtures";
import { ReportEditorPage } from "./pageObjects/report-editor.page";
import {
  AOR_NAME_LABEL,
  GENERAL_INFORMATION_SECTION,
} from "../utils/report-edit-shared-helpers";

test.describe("Shared annual report", () => {
  test("should open the same A1 report for state user and admin user", async ({
    annualReport,
    statePage,
    adminPage,
  }) => {
    const { id, state } = annualReport;
    for (const page of [statePage.page, adminPage.page]) {
      const editor = new ReportEditorPage(page);
      await editor.navigateToSection(
        "RHTP",
        state,
        id,
        GENERAL_INFORMATION_SECTION
      );
      await expect(editor.getTextField(AOR_NAME_LABEL)).toBeVisible();
    }
  });
});

test.describe("Submitted annual report", () => {
  test.slow();

  test("state user can open the submitted A1 as read-only", async ({
    submittedAnnualReport,
    statePage,
  }) => {
    const editor = new ReportEditorPage(statePage.page);
    await editor.navigateToSection(
      "RHTP",
      submittedAnnualReport.state,
      submittedAnnualReport.id,
      GENERAL_INFORMATION_SECTION
    );
    await expect(editor.getTextField(AOR_NAME_LABEL)).toBeVisible();
    await expect(editor.getTextField(AOR_NAME_LABEL)).not.toBeEditable();
  });
});
