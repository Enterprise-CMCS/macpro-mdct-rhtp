import { test, expect } from "./fixtures/report-fixtures";
import { ReportEditorPage } from "./pageObjects/report-editor.page";
import {
  AOR_NAME_LABEL,
  createArtifactId,
  GENERAL_INFORMATION_SECTION,
} from "../utils/report-edit-shared-helpers";

test.describe("Shared annual report", () => {
  test("state user can edit A1 and admin can open the same report", async ({
    annualReport,
    statePage,
    adminPage,
  }) => {
    const { id, state } = annualReport;
    const stateEditor = new ReportEditorPage(statePage.page);
    await stateEditor.navigateToSection(
      "RHTP",
      state,
      id,
      GENERAL_INFORMATION_SECTION
    );
    const value = `AOR Name ${createArtifactId()}`;
    await Promise.all([
      stateEditor.waitForSaveResponse(),
      (async () => {
        await stateEditor.fillTextField(AOR_NAME_LABEL, value);
        await stateEditor.getTextField(AOR_NAME_LABEL).blur();
      })(),
    ]);

    const adminEditor = new ReportEditorPage(adminPage.page);
    await adminEditor.navigateToSection(
      "RHTP",
      state,
      id,
      GENERAL_INFORMATION_SECTION
    );
    await expect(adminEditor.getTextField(AOR_NAME_LABEL)).toHaveValue(value);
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
