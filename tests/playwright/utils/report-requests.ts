import type { APIRequestContext, Page } from "@playwright/test";

type ReportSummary = {
  id: string;
  state: string;
  type: "RHTP";
  subTypeKey: string;
  status: string;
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
  value.status.length > 0;

export function assertAnnualReport(
  value: unknown,
  state: string
): asserts value is AnnualReport {
  if (!isReportSummary(value, state) || value.subTypeKey !== "A1") {
    throw new Error("Expected an A1 report for the configured E2E state");
  }
}

export async function createReportRequests(
  page: Page,
  request: APIRequestContext,
  state: string
) {
  await page.goto("/");
  const auth = await page.evaluate(() => {
    const env = (
      window as Window & { _env_?: { API_URL?: string; STAGE?: string } }
    )._env_;
    const tokenKey = Object.keys(localStorage).find(
      (key) =>
        key.startsWith("CognitoIdentityServiceProvider.") &&
        key.endsWith(".idToken")
    );
    return {
      apiUrl: env?.API_URL,
      stage: env?.STAGE,
      token: tokenKey ? localStorage.getItem(tokenKey) : undefined,
    };
  });
  if (!auth.apiUrl || !auth.token) {
    throw new Error("The session must provide an API URL and ID token");
  }
  const applicationUrl = new URL(page.url());
  const apiUrl = new URL(auth.apiUrl);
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
    !!auth.stage &&
    /^[a-z0-9_-]+$/i.test(auth.stage) &&
    auth.stage.toLowerCase() !== "production" &&
    apiUrl.pathname.replace(/\/+$/, "") === `/${auth.stage}`;
  if (!local && !deployed) {
    throw new Error("Report seeding requires a non-production RHTP deployment");
  }

  const apiBase = auth.apiUrl.replace(/\/+$/, "");
  const endpoint = `${apiBase}/reports/RHTP/${encodeURIComponent(state)}`;
  const headers = { "x-api-key": auth.token };

  return {
    async list(): Promise<ReportSummary[]> {
      const response = await request.get(endpoint, { headers });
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
    },
    async create(): Promise<unknown> {
      try {
        const response = await request.post(endpoint, { headers, data: {} });
        if (!response.ok()) {
          throw new Error(
            `HTTP ${response.status()}: ${await response.text()}`
          );
        }
        return await response.json();
      } catch (error) {
        throw new Error(
          "Could not create or read the A1 report; inspect the E2E state before retrying",
          { cause: error }
        );
      }
    },
    async release(id: string): Promise<void> {
      const releaseEndpoint = `${apiBase}/reports/release/RHTP/${encodeURIComponent(state)}/${encodeURIComponent(id)}`;
      const response = await request.put(releaseEndpoint, { headers });
      if (!response.ok()) {
        throw new Error(`Could not release A1: HTTP ${response.status()}`);
      }
    },
  };
}

export async function getOrCreateAnnualReport(
  api: {
    list(): Promise<ReportSummary[]>;
    create(): Promise<unknown>;
  },
  state: string
): Promise<AnnualReport> {
  const reports = await api.list();
  let report: unknown = reports.find((item) => item.subTypeKey === "A1");
  if (!report) {
    if (reports.length > 0) {
      throw new Error("The E2E state has reports but no A1; no changes made");
    }
    report = await api.create();
  }
  assertAnnualReport(report, state);
  const { id, status } = report;
  return { id, state, type: "RHTP", subTypeKey: "A1", status };
}
