import { test, expect } from "./fixtures/report-fixtures";
import { verifyReportSectionShell } from "../utils/report-edit-assertions";
import {
  createArtifactId,
  SUSTAINABILITY_AND_HIGHLIGHTS_SECTION,
  getReportTestRunId,
} from "../utils/report-edit-shared-helpers";
import {
  ReportSustainabilityPage,
  type SustainabilityFieldEditability,
  type SustainabilityFieldValues,
} from "./pageObjects/report-sustainability.page";
import { StatePage } from "./pageObjects/state.page";

const REPORT_TEST_RUN_ID = getReportTestRunId();

const SUSTAINABILITY_TEST_DATA = {
  successStories:
    "This is a test success story demonstrating measurable outcomes from RHT implementation." +
    ` Run: ${REPORT_TEST_RUN_ID}`,
  sustainabilityPlan:
    "Our sustainability strategy includes long-term funding commitments and workforce development partnerships." +
    ` Run: ${REPORT_TEST_RUN_ID}`,
};

type SustainabilityEditorSetup = {
  editor: ReportSustainabilityPage;
  fields: SustainabilityFieldEditability;
};

const openSustainabilityEditor = async (
  statePage: StatePage,
  annualReport: { id: string; state: string }
): Promise<SustainabilityEditorSetup> => {
  const editor = new ReportSustainabilityPage(statePage.page);
  await editor.navigateToSection(
    "RHTP",
    annualReport.state,
    annualReport.id,
    SUSTAINABILITY_AND_HIGHLIGHTS_SECTION
  );
  const fields = await editor.getFieldEditability();
  await expect(editor.successStoriesField).toBeEditable();
  await expect(editor.sustainabilityPlanningField).toBeEditable();
  return { editor, fields };
};

const createSustainabilityValues = (): SustainabilityFieldValues => {
  const runId = createArtifactId();
  return {
    successStories: `${SUSTAINABILITY_TEST_DATA.successStories} ${runId}`,
    sustainabilityPlan: `${SUSTAINABILITY_TEST_DATA.sustainabilityPlan} ${runId}`,
  };
};

test.describe("Report Editing - Sustainability Persistence", () => {
  test("should fill Sustainability and Highlights text areas", async ({
    statePage,
    annualReport,
  }) => {
    const { editor, fields } = await openSustainabilityEditor(
      statePage,
      annualReport
    );
    const values = createSustainabilityValues();

    await verifyReportSectionShell(editor, {
      sectionId: SUSTAINABILITY_AND_HIGHLIGHTS_SECTION,
      heading: "Sustainability and Highlights",
      previousButtonVisibility: "visible",
      continueButtonVisibility: "visible",
    });
    await expect(editor.successStoriesHeading).toBeVisible();
    await expect(editor.sustainabilityPlanningHeading).toBeVisible();
    await editor.fillEditableFields(values, fields);

    await expect(editor.successStoriesField).toHaveValue(values.successStories);
    await expect(editor.sustainabilityPlanningField).toHaveValue(
      values.sustainabilityPlan
    );
  });

  test("should update autosave indicator when editing Sustainability and Highlights @regression", async ({
    statePage,
    annualReport,
  }) => {
    const { editor, fields } = await openSustainabilityEditor(
      statePage,
      annualReport
    );
    const values = createSustainabilityValues();

    await expect(editor.saveStatusText).toBeHidden();
    await editor.fillEditableFields(values, fields);

    await editor.expectAutosaveIndicator();
  });

  test("should edit text fields in Sustainability and Highlights and verify persistence @regression", async ({
    statePage,
    annualReport,
  }) => {
    const { editor, fields } = await openSustainabilityEditor(
      statePage,
      annualReport
    );
    const values = createSustainabilityValues();
    const { reportType, state, reportId } = editor.getCurrentRouteParams();

    await editor.fillEditableFields(values, fields);
    await editor.expectAutosaveIndicator();

    await editor.reloadAndReturnToSection(
      reportType,
      state,
      reportId,
      SUSTAINABILITY_AND_HIGHLIGHTS_SECTION
    );

    await expect(editor.successStoriesField).toHaveValue(values.successStories);
    await expect(editor.sustainabilityPlanningField).toHaveValue(
      values.sustainabilityPlan
    );
  });
});
