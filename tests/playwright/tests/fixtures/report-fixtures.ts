import { test as base } from "./base";
import { stateAbbreviation } from "../../utils/consts";
import {
  type AnnualReport,
  createReportRequests,
  getOrCreateAnnualReport,
} from "../../utils/report-requests";
import { ReportEditorPage } from "../pageObjects/report-editor.page";
import { REVIEW_SUBMIT_SECTION } from "../../utils/report-edit-shared-helpers";
import { prepareAndSubmitReport } from "../../utils/report-edit-submission-helpers";

export { expect } from "./base";

type ReportFixtures = {
  annualReport: AnnualReport;
  submittedAnnualReport: AnnualReport;
};

type ReportRequests = Awaited<ReturnType<typeof createReportRequests>>;

async function releaseAnnualReport(
  report: AnnualReport,
  api: ReportRequests,
  adminApi: ReportRequests
) {
  await adminApi.release(report.id);
  const released = (await api.list()).find((item) => item.id === report.id);
  if (released?.status !== "In progress") {
    throw new Error(`A1 for ${report.state} was not released for editing`);
  }
  report.status = released.status;
}

async function releaseSubmittedAnnualReport(
  report: AnnualReport,
  api: ReportRequests,
  adminApi: ReportRequests
) {
  const current = (await api.list()).find((item) => item.id === report.id);
  if (!current) {
    throw new Error(`A1 for ${report.state} was not found during cleanup`);
  }
  if (current.status === "Submitted") {
    await releaseAnnualReport(report, api, adminApi);
  }
}

export const test = base.extend<ReportFixtures>({
  annualReport: async ({ request, statePage, adminPage }, use) => {
    const api = await createReportRequests(
      statePage.page,
      request,
      stateAbbreviation
    );
    const report = await getOrCreateAnnualReport(api, stateAbbreviation);
    if (report.status === "Submitted") {
      const adminApi = await createReportRequests(
        adminPage.page,
        request,
        stateAbbreviation
      );
      await releaseAnnualReport(report, api, adminApi);
    }
    if (report.status !== "Not started" && report.status !== "In progress") {
      throw new Error(
        `A1 for ${report.state} is "${report.status}"; an unsubmitted A1 is required. Existing reports were not deleted or reset.`
      );
    }
    await use(report);
  },

  submittedAnnualReport: async ({ request, statePage, adminPage }, use) => {
    const api = await createReportRequests(
      statePage.page,
      request,
      stateAbbreviation
    );
    const report = await getOrCreateAnnualReport(api, stateAbbreviation);
    const adminApi = await createReportRequests(
      adminPage.page,
      request,
      stateAbbreviation
    );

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

        const reports = await api.list();
        const submitted = reports.find((item) => item.id === report.id);
        if (submitted?.status !== "Submitted") {
          throw new Error(
            `A1 for ${report.state} was not returned as submitted after submission`
          );
        }
        report.status = submitted.status;
      }

      await use(report);
    } finally {
      await releaseSubmittedAnnualReport(report, api, adminApi);
    }
  },
});
