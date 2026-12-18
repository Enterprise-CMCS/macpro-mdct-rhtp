import { Mock } from "vitest";
import { StatusCodes } from "../../libs/response-lib";
import { proxyEvent } from "../../testing/proxyEvent";
import { APIGatewayProxyEvent, User } from "../../types/types";
import { canWriteState, isAdminUser } from "../../utils/authorization";
import { validReport } from "../../utils/tests/mockReport";
import { submitReport } from "./submit";
import { authenticatedUser } from "../../utils/authentication";
import { ReportStatus, userCanSubmit, UserRoles } from "@rhtp/shared";
import { sendEmail } from "../../utils/notifications/email";
import { validateReportPayload } from "../../utils/reportValidation";
import { isFeatureFlagEnabled } from "../../utils/featureFlags";

vi.mock("../../utils/authentication");
const mockAuthenticatedUser = vi.mocked(authenticatedUser);
mockAuthenticatedUser.mockResolvedValue({
  role: UserRoles.STATE_USER,
  state: "PA",
  email: "stateuser@test.com",
} as User);

vi.mock("../../utils/authorization", () => ({
  canWriteState: vi.fn().mockReturnValue(true),
  isAdminUser: vi.fn().mockReturnValue(false),
}));

vi.mock("../../storage/reports", () => ({
  putReport: () => vi.fn(),
}));

vi.mock("../../utils/reportValidation", () => ({
  validateReportPayload: vi.fn(),
}));

vi.mock("../../utils/notifications/email", () => ({
  sendEmail: vi.fn(),
}));

vi.mock("../../utils/featureFlags");
const mockFeatureFlagCheck = vi.mocked(isFeatureFlagEnabled);

vi.mock("@rhtp/shared", async (importOriginal) => ({
  ...(await importOriginal()),
  userCanSubmit: vi.fn(),
}));
const mockUserCanSubmit = vi.mocked(userCanSubmit);

const invalidReport = JSON.stringify({
  type: "RHTP",
  state: "PA",
  id: "RHTPPA123",
});
const report = JSON.stringify(validReport);

const validPath = {
  reportType: validReport.type,
  state: validReport.state,
  id: validReport.id,
};
const testEvent: APIGatewayProxyEvent = {
  ...proxyEvent,
  pathParameters: validPath,
  headers: { "cognito-identity-id": "test" },
  body: report,
};

describe("Test submit report handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFeatureFlagCheck.mockResolvedValue(false); // generally avoid extra check required by emailRestrictedSubmission flag
  });

  test("Test missing path params", async () => {
    const badTestEvent = {
      ...proxyEvent,
      pathParameters: {},
    } as APIGatewayProxyEvent;
    const res = await submitReport(badTestEvent);
    expect(res.statusCode).toBe(StatusCodes.BadRequest);
  });

  it("should return 403 if user is not authorized", async () => {
    (canWriteState as Mock).mockReturnValueOnce(false);
    const response = await submitReport(testEvent);
    expect(response.statusCode).toBe(StatusCodes.Forbidden);
  });

  test("Test missing body", async () => {
    const emptyBodyEvent = {
      ...proxyEvent,
      pathParameters: validPath,
      body: null,
    } as APIGatewayProxyEvent;
    const res = await submitReport(emptyBodyEvent);
    expect(res.statusCode).toBe(StatusCodes.BadRequest);
  });

  test("Test invalid report", async () => {
    const emptyBodyEvent = {
      ...proxyEvent,
      pathParameters: validPath,
      body: invalidReport,
    } as APIGatewayProxyEvent;
    const res = await submitReport(emptyBodyEvent);
    expect(res.statusCode).toBe(StatusCodes.BadRequest);
  });

  test("Test body + param mismatch", async () => {
    const badType = {
      ...proxyEvent,
      pathParameters: { ...validPath, reportType: "ZZ" },
      body: report,
    } as APIGatewayProxyEvent;
    const badState = {
      ...proxyEvent,
      pathParameters: validPath,
      body: JSON.stringify({ ...validReport, state: "OR" }),
    } as APIGatewayProxyEvent;
    const badId = {
      ...proxyEvent,
      pathParameters: { ...validPath, id: "ZZOR1234" },
      body: report,
    } as APIGatewayProxyEvent;

    const resType = await submitReport(badType);
    expect(resType.statusCode).toBe(StatusCodes.BadRequest);
    const resState = await submitReport(badState);
    expect(resState.statusCode).toBe(StatusCodes.BadRequest);
    const resId = await submitReport(badId);
    expect(resId.statusCode).toBe(StatusCodes.BadRequest);
  });

  test("Test submit fails if emailRestrictedSubmission flag is enabled and email check returns false", async () => {
    mockFeatureFlagCheck.mockResolvedValue(true); // enable emailRestrictedSubmission flag flow
    mockUserCanSubmit.mockReturnValue(false); // simulate emails not matching
    const res = await submitReport(testEvent);

    expect(res.statusCode).toBe(StatusCodes.Forbidden);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test("Test submit fails if emailRestrictedSubmission flag is enabled and email check returns false", async () => {
    mockFeatureFlagCheck.mockResolvedValue(true); // enable emailRestrictedSubmission flag flow
    mockUserCanSubmit.mockReturnValue(true); // simulate emails matching
    const res = await submitReport(testEvent);

    expect(res.statusCode).toBe(StatusCodes.Ok);
    expect(sendEmail).toHaveBeenCalled();
  });

  test("Test Successful submit", async () => {
    const res = await submitReport(testEvent);

    expect(res.statusCode).toBe(StatusCodes.Ok);
    expect(sendEmail).toHaveBeenCalled();
  });

  test("sets PO Submitted status when an admin submits a report", async () => {
    (isAdminUser as Mock).mockReturnValueOnce(true);

    const res = await submitReport(testEvent);

    expect(res.statusCode).toBe(StatusCodes.Ok);
    expect(validateReportPayload).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReportStatus.PO_SUBMITTED })
    );
  });
});
