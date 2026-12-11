import { test as base } from "./base";
import { stateAbbreviation } from "../../utils/consts";
import {
  type AnnualReport,
  assertSeedEnvironment,
  getAnnualReport,
  getOrCreateAnnualReport,
} from "../../utils/report-seeding";
import { AdminDashboardPage } from "../pageObjects/admin-dashboard.page";
import { AdminPage } from "../pageObjects/admin.page";
import { ReportEditorPage } from "../pageObjects/report-editor.page";
import { StatePage } from "../pageObjects/state.page";
import { REVIEW_SUBMIT_SECTION } from "../../utils/report-edit-shared-helpers";
import { prepareAndSubmitReport } from "../../utils/report-edit-submission-helpers";

export { expect } from "./base";

type ReportFixtures = {
  annualReport: AnnualReport;
  submittedAnnualReport: AnnualReport;
};

async function releaseAnnualReport(
  report: AnnualReport,
  statePage: StatePage,
  adminPage: AdminPage
) {
  await new AdminDashboardPage(adminPage.page).unlockReport(report.name);
  const released = await getAnnualReport(statePage.page, report.state);
  if (released.id !== report.id || released.status !== "In progress") {
    throw new Error(`A1 for ${report.state} was not released for editing`);
  }
  report.status = released.status;
}

async function releaseSubmittedAnnualReport(
  report: AnnualReport,
  statePage: StatePage,
  adminPage: AdminPage
) {
  const current = await getAnnualReport(statePage.page, report.state);
  if (current.id !== report.id) {
    throw new Error(`A1 for ${report.state} was not found during cleanup`);
  }
  if (current.status === "Submitted") {
    await releaseAnnualReport(current, statePage, adminPage);
  }
}

export const test = base.extend<ReportFixtures>({
  annualReport: async ({ statePage, adminPage }, use) => {
    await assertSeedEnvironment(statePage.page);
    const report = await getOrCreateAnnualReport(
      statePage.page,
      stateAbbreviation
    );
    if (report.status === "Submitted") {
      await releaseAnnualReport(report, statePage, adminPage);
    }
    if (report.status !== "Not started" && report.status !== "In progress") {
      throw new Error(
        `A1 for ${report.state} is "${report.status}"; an unsubmitted A1 is required. Existing reports were not deleted or reset.`
      );
    }
    await use(report);
  },

  submittedAnnualReport: async ({ statePage, adminPage }, use) => {
    await assertSeedEnvironment(statePage.page);
    const report = await getOrCreateAnnualReport(
      statePage.page,
      stateAbbreviation
    );

    let setupFailed = false;
    let setupError: unknown;
    try {
      if (report.status !== "Submitted") {
        if (
          report.status !== "Not started" &&
          report.status !== "In progress"
        ) {
          throw new Error(
            `A1 for ${report.state} is "${report.status}"; a submitted or unsubmitted A1 is required.`
          );
        }

        await new AdminDashboardPage(adminPage.page).assertCanUnlockReport(
          report.name
        );
        const editor = new ReportEditorPage(statePage.page);
        await editor.navigateToSection(
          "RHTP",
          report.state,
          report.id,
          REVIEW_SUBMIT_SECTION
        );
        const outcome = await prepareAndSubmitReport(editor);
        if (!outcome.submitted) {
          throw new Error(
            `Could not submit A1 for ${report.state}: ${outcome.reason ?? "unknown reason"}`
          );
        }

        const submitted = await getAnnualReport(statePage.page, report.state);
        if (submitted.id !== report.id || submitted.status !== "Submitted") {
          throw new Error(
            `A1 for ${report.state} was not returned as submitted after submission`
          );
        }
        report.status = submitted.status;
      }

      await use(report);
    } catch (error) {
      setupFailed = true;
      setupError = error;
    }

    try {
      await releaseSubmittedAnnualReport(report, statePage, adminPage);
    } catch (error) {
      if (!setupFailed) throw error;
      console.error("Failed to release A1 after a setup error:", error);
    }
    if (setupFailed) throw setupError;
  },
});
