/*
 * Averages first-submission and resubmission times in submitted reports.
 * Submitted, PO Submitted, and Accepted reports are all considered submitted.
 * Only reads report metadata from DynamoDB; report pages are not returned.
 *
 * Export AWS Credentials first, then add STAGE.
 *
 * export STAGE="val"
 * npx tsx scripts/reportCompletionMetrics.ts
 */
import { isCompleteStatus } from "@rhtp/shared";
import { scanReportSubmissionData } from "./utils/dynamo.ts";

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const averageDays = (time: number, count: number) =>
  count
    ? `${Number((time / count / MILLISECONDS_PER_DAY).toFixed(2))} days`
    : "N/A";

async function main() {
  if (!process.env.STAGE) throw new Error("STAGE is required");

  const reports = await scanReportSubmissionData();

  let firstSubmissionTime = 0;
  let resubmissionTime = 0;
  let submittedReports = 0;
  let resubmittedReports = 0;
  let resubmissions = 0;

  for (const report of reports) {
    if (!isCompleteStatus(report.status)) continue;

    const dates = report.submissionDates;
    if (
      !Number.isFinite(report.created) ||
      !dates?.length ||
      dates.some(
        ({ submitted }) =>
          !Number.isFinite(submitted) || submitted < report.created
      ) ||
      dates.length !== report.submissionCount
    ) {
      throw new Error(`Invalid submission history for report ${report.id}`);
    }

    const timestamps = dates
      .map(({ submitted }) => submitted)
      .toSorted((a, b) => a - b);

    firstSubmissionTime += timestamps[0] - report.created;
    submittedReports += 1;
    if (timestamps.length > 1) resubmittedReports += 1;

    for (let i = 1; i < timestamps.length; i++) {
      resubmissionTime += timestamps[i] - timestamps[i - 1];
      resubmissions += 1;
    }
  }

  console.log(
    [
      "RHTP Metrics - Average report completion time from creation to submission",
      "",
      `First submission: ${averageDays(firstSubmissionTime, submittedReports)} (${submittedReports} reports)`,
      "",
      `Any resubmission: ${averageDays(resubmissionTime, resubmissions)} (${resubmittedReports} reports)`,
    ].join("\n")
  );
}

main();
