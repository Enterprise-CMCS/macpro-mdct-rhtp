import { SurveyData } from "@rhtp/shared";
import { createSurvey } from "./survey";
import { initAuthManager } from "utils/auth/authLifecycle";

const mockSurvey: SurveyData = {
  key: "key-12345",
  reportId: "id-123456",
  user: "mail@mail.com",
  responses: [{ label: "question?", answer: "answer" }],
};

describe("createSurvey()", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    initAuthManager();
    vi.runAllTimers();
  });
  test("executes", () => {
    expect(createSurvey(mockSurvey)).toBeTruthy();
  });
});
