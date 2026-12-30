/*
 * Sums the attachments in submitted reports, by section and by report type.
 * Submitted, PO Submitted, and Accepted reports are all considered submitted.
 * Only reads DynamoDB;
 *
 * Export AWS Credentials first, then add STAGE.
 *
 * export STAGE="val"
 * npx tsx scripts/reportAttachmentMetrics.ts
 *
 * TODO: Need to add github action to run this by-weekly
 */
import { ElementType, isCompleteStatus, PageElement } from "@rhtp/shared";
import { scanAndCompileReports } from "./utils/dynamo.ts";

type Tally = { attachments: number; reports: number };

const sections = [
  "Initiatives",
  "State policy commitments",
  "Obligated and spent funds",
  "Success Stories",
  "Sustainability Planning",
] as const;

type Section = (typeof sections)[number];

const getSection = (element: PageElement): Section | undefined => {
  switch (element.type) {
    case ElementType.AttachmentTable:
      return "Initiatives";
    case ElementType.ObligatedAndSpentFundsAttachment:
      return "Obligated and spent funds";
    case ElementType.AttachmentArea:
      if (element.id === "commitment-attachments")
        return "State policy commitments";
      if (element.id === "success-attachments") return "Success Stories";
      if (element.id === "sustainability-attachments")
        return "Sustainability Planning";
  }
  return undefined;
};

const countBySection = (
  elements: PageElement[],
  counts: Partial<Record<Section, number>> = {}
) => {
  for (const element of elements) {
    if (element.type === ElementType.AccordionGroup) {
      for (const accordion of element.accordions) {
        countBySection(accordion.elements as PageElement[], counts);
      }
      continue;
    }
    const section = getSection(element);
    if (section && "answer" in element && Array.isArray(element.answer)) {
      counts[section] = (counts[section] ?? 0) + element.answer.length;
    }
  }
  return counts;
};

const addToTally = (tally: Tally, attachments: number) => {
  tally.attachments += attachments;
  tally.reports += 1;
};

const formatTally = (label: string, { attachments, reports }: Tally) =>
  `${label}: ${attachments} attachments (${reports} reports)`;

async function main() {
  if (!process.env.STAGE) throw new Error("STAGE is required");

  const reports = await scanAndCompileReports(undefined, undefined);

  const sectionTallies = new Map<Section, Tally>(
    sections.map((section) => [section, { attachments: 0, reports: 0 }])
  );
  const typeTallies = new Map<string, Tally>();

  for (const report of reports) {
    if (!isCompleteStatus(report.status)) continue;

    const counts = countBySection(
      report.pages.flatMap((page) => page.elements ?? [])
    );

    let total = 0;
    for (const section of sections) {
      const count = counts[section];
      if (!count) continue;
      total += count;
      addToTally(sectionTallies.get(section)!, count);
    }

    const typeTally = typeTallies.get(report.subTypeKey) ?? {
      attachments: 0,
      reports: 0,
    };
    addToTally(typeTally, total);
    typeTallies.set(report.subTypeKey, typeTally);
  }

  console.log(
    [
      "RHTP Metrics - Sum of attachments by section and by report type in submitted reports",
      "",
      ...[...sectionTallies].map(([section, tally]) =>
        formatTally(section, tally)
      ),
      "",
      "Total attachments by report type:",
      ...[...typeTallies].map(([type, tally]) => formatTally(type, tally)),
    ].join("\n")
  );
}

main();
