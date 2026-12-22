import { type Page } from "@playwright/test";
import { DashboardPage } from "../tests/pageObjects/dashboard.page";
import { ReportModalPage } from "../tests/pageObjects/report-modal.page";

type ReportSummary = {
  id: string;
  state: string;
  type: "RHTP";
  subTypeKey: string;
  status: string;
  name: string;
};

export type AnnualReport = ReportSummary & { subTypeKey: "A1" };

const isReportSummary = (
  value: unknown,
  state: string
): value is ReportSummary =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  value.id.length > 0 &&
  "state" in value &&
  value.state === state &&
  "type" in value &&
  value.type === "RHTP" &&
  "subTypeKey" in value &&
  typeof value.subTypeKey === "string" &&
  value.subTypeKey.length > 0 &&
  "status" in value &&
  typeof value.status === "string" &&
  value.status.length > 0 &&
  "name" in value &&
  typeof value.name === "string" &&
  value.name.length > 0;

export async function assertSeedEnvironment(page: Page): Promise<void> {
  await page.goto("/");
  const env = await page.evaluate(() => {
    return (window as Window & { _env_?: { API_URL?: string; STAGE?: string } })
      ._env_;
  });
  if (!env?.API_URL) {
    throw new Error("The session must provide an API URL");
  }
  const applicationUrl = new URL(page.url());
  const apiUrl = new URL(env.API_URL);
  const local =
    applicationUrl.origin === "http://localhost:3000" &&
    (apiUrl.hostname === "localhost" ||
      apiUrl.hostname.endsWith(".localhost.localstack.cloud")) &&
    apiUrl.pathname.replace(/\/+$/, "") === "/localstack";
  const deployed =
    applicationUrl.protocol === "https:" &&
    apiUrl.protocol === "https:" &&
    /^[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/i.test(
      apiUrl.hostname
    ) &&
    !!env.STAGE &&
    /^[a-z0-9_-]+$/i.test(env.STAGE) &&
    env.STAGE.toLowerCase() !== "production" &&
    apiUrl.pathname.replace(/\/+$/, "") === `/${env.STAGE}`;
  if (!local && !deployed) {
    throw new Error("Report seeding requires a non-production RHTP deployment");
  }
}

async function listReports(
  page: Page,
  state: string
): Promise<ReportSummary[]> {
  const dashboard = new DashboardPage(page);
  const [response] = await Promise.all([
    page.waitForResponse((response) => {
      const path = new URL(response.url()).pathname;
      return (
        response.request().method() === "GET" &&
        path.endsWith(`/reports/RHTP/${encodeURIComponent(state)}`)
      );
    }),
    dashboard.navigateToDashboard("RHTP", state),
  ]);
  if (!response.ok()) {
    throw new Error(`Could not list reports: HTTP ${response.status()}`);
  }
  const reports: unknown = await response.json();
  if (
    !Array.isArray(reports) ||
    !reports.every((report) => isReportSummary(report, state))
  ) {
    throw new Error("The report list contains invalid report metadata");
  }
  return reports;
}

export async function getAnnualReport(
  page: Page,
  state: string
): Promise<AnnualReport> {
  const report = (await listReports(page, state)).find(
    (item) => item.subTypeKey === "A1"
  );
  if (!report || report.subTypeKey !== "A1") {
    throw new Error(`A1 for ${state} was not found`);
  }
  return { ...report, subTypeKey: "A1" };
}

export async function getOrCreateAnnualReport(
  page: Page,
  state: string
): Promise<AnnualReport> {
  const reports = await listReports(page, state);
  const report = reports.find((item) => item.subTypeKey === "A1");
  if (report) {
    return { ...report, subTypeKey: "A1" };
  }
  if (reports.length > 0) {
    throw new Error("The E2E state has reports but no A1; no changes made");
  }

  const dashboard = new DashboardPage(page);
  const modal = new ReportModalPage(page);
  await dashboard.openCreateModal();
  const outcome = await modal.submitCreateModal();
  if (outcome.status !== "created") {
    throw new Error(
      `Could not create A1 for ${state}: ${outcome.errorText ?? "creation was blocked"}`
    );
  }
  return getAnnualReport(page, state);
}
