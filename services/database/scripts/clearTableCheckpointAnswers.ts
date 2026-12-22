/*
 * Clearing the answer prop in TableCheckpointTemplates
 * Updates:
 *  - 'answer' in the table checkpoint answer will be replaced with []
 *
 * Export AWS Credentials first, make sure stage is included
 *
 * export STAGE="main"
 * npx tsx scripts/clearTableCheckpointAnswers.ts
 */
import { PageElement } from "@rhtp/shared";
import { putReport, scanAndCompileReports } from "./utils/dynamo.ts";

const logPrefix = () => new Date().toISOString() + " | ";

async function main() {
  console.info("Beginning Scan of DB Records");
  const reports = await scanAndCompileReports(["A1", "Q1"], undefined); // get A1 and Q1 reports for all states
  for (const record of reports) {
    for (const page of record.pages) {
      if ("initiativeNumber" in page) {
        updateElementById(page.elements, "checkpoint-table");
      }
    }
    await putReport(record);
  }

  console.info(`${logPrefix()} Dynamo Records Updated: ${reports.length}`);
}

const updateElementById = (elements: PageElement[], id: string) => {
  for (const element of elements) {
    if (element.id === id) {
      if ("answer" in element) {
        element.answer = [];
      }
      (element as any).cmsAdminCanEditInSubmitted = true;
    }
  }
};

main();
