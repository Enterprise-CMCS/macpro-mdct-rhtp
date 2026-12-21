import { Report } from "../types/reports";
import { userCanSubmit } from "./submissionCheck";

const testReport = {
  id: "123",
  pages: [],
} as unknown as Report;

const userEmail = "stateuser@test.com";

describe("userCanSubmit", () => {
  test("can't submit if no matching report page", () => {
    const result = userCanSubmit(testReport, userEmail);
    expect(result).toEqual(false);
  });

  test("can't submit if no matching email", () => {
    const testReportWithGeneralInfoPage = {
      ...testReport,
      pages: [
        {
          id: "general-information",
          elements: [
            {
              id: "aor-email",
              answer: "not-a-match@email.com",
            },
            {
              id: "pipd-email",
              answer: "not-a-match@email.com",
            },
          ],
        },
      ],
    } as Report;
    const result = userCanSubmit(testReportWithGeneralInfoPage, userEmail);
    expect(result).toEqual(false);
  });

  test("can submit with matching email, handles capitalization and punctuation", () => {
    const testReportWithMatchingEmails = {
      ...testReport,
      pages: [
        {
          id: "general-information",
          elements: [
            {
              id: "aor-email",
              answer: "State.User@test.com",
            },
            {
              id: "pipd-email",
              answer: "not-a-match@email.com",
            },
          ],
        },
      ],
    } as Report;
    const result = userCanSubmit(testReportWithMatchingEmails, userEmail);
    expect(result).toEqual(true);
  });
});
