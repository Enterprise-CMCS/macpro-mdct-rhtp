import {
  canCreateSurvey,
  canModifyNotificationRecipients,
  canPatchSubmittedReport,
  canReadAnyReport,
  canReadInternalComments,
  canReadState,
  canReleaseReport,
  canRequestZip,
  canWriteBanner,
  canWriteComments,
  canWriteInitiatives,
  canWriteState,
} from "../authorization";
import { isFeatureFlagEnabled } from "../featureFlags";
import { User } from "../../types/types";
import {
  ReportType,
  StateAbbr,
  UserRoles,
  ZipRequestTypes,
} from "@rhtp/shared";

vi.mock("../featureFlags", () => ({
  isFeatureFlagEnabled: vi.fn(),
}));

const adminUser = {
  role: UserRoles.ADMIN,
} as User;

const approverUser = {
  role: UserRoles.APPROVER,
} as User;

const internalUser = {
  role: UserRoles.INTERNAL,
} as User;

const helpDeskUser = {
  role: UserRoles.HELP_DESK,
} as User;

const stateUser = {
  role: UserRoles.STATE_USER,
  state: "CO",
} as User;

const projectOfficerUser = {
  role: UserRoles.PROJECT_OFFICER,
} as User;

describe("Authorization functions", () => {
  describe("canReadState", () => {
    test("should allow all non-state-user roles", () => {
      expect(canReadState(adminUser, "CO")).toBe(true);
      expect(canReadState(approverUser, "CO")).toBe(true);
      expect(canReadState(internalUser, "CO")).toBe(true);
      expect(canReadState(helpDeskUser, "CO")).toBe(true);
    });

    test("should allow state users to read their own state", () => {
      expect(canReadState(stateUser, "CO")).toBe(true);
    });

    test("should forbid state users to read other states", () => {
      expect(canReadState(stateUser, "TX")).toBe(false);
    });
  });

  describe("canWriteState", () => {
    test("should temporarily allow admin roles", () => {
      expect(canWriteState(adminUser, "CO")).toBe(true);
    });

    test("should allow state users to write their own state", () => {
      expect(canWriteState(stateUser, "CO")).toBe(true);
    });

    test("should forbid state users to write other states", () => {
      expect(canWriteState(stateUser, "TX")).toBe(false);
    });

    test("should reject other roles", () => {
      expect(canWriteState(internalUser, "CO")).toBe(false);
      expect(canWriteState(helpDeskUser, "CO")).toBe(false);
    });
  });

  describe("canWriteInitiatives", () => {
    test("should allow admins and approvers", () => {
      expect(canWriteInitiatives(adminUser)).toBe(true);
      expect(canWriteInitiatives(approverUser)).toBe(true);
    });

    test("should not allow state users, help desk, and internal users", () => {
      expect(canWriteInitiatives(stateUser)).toBe(false);
      expect(canWriteInitiatives(helpDeskUser)).toBe(false);
      expect(canWriteInitiatives(internalUser)).toBe(false);
    });
  });

  describe("canWriteBanner", () => {
    test("should only allow admins", () => {
      expect(canWriteBanner(adminUser)).toBe(true);
    });

    test("should forbid others", () => {
      expect(canWriteBanner(approverUser)).toBe(false);
      expect(canWriteBanner(stateUser)).toBe(false);
      expect(canWriteBanner(helpDeskUser)).toBe(false);
      expect(canWriteBanner(internalUser)).toBe(false);
    });
  });

  describe("canReleaseReport", () => {
    test("should allow admins and approvers", () => {
      expect(canReleaseReport(adminUser)).toBe(true);
      expect(canReleaseReport(approverUser)).toBe(true);
    });

    test("should not allow state users, help desk, and internal users", () => {
      expect(canReleaseReport(stateUser)).toBe(false);
      expect(canReleaseReport(helpDeskUser)).toBe(false);
      expect(canReleaseReport(internalUser)).toBe(false);
    });
  });

  describe("canPatchSubmittedReport", () => {
    beforeEach(() => {
      vi.mocked(isFeatureFlagEnabled).mockReset().mockResolvedValue(true);
    });

    test("uses adminCanEditReport for admins and approvers", async () => {
      expect(await canPatchSubmittedReport(adminUser)).toBe(true);
      expect(await canPatchSubmittedReport(approverUser)).toBe(true);
      expect(isFeatureFlagEnabled).toHaveBeenNthCalledWith(
        1,
        "adminCanEditReport"
      );
      expect(isFeatureFlagEnabled).toHaveBeenNthCalledWith(
        2,
        "adminCanEditReport"
      );
    });

    test("uses poCanEditReport for project officers", async () => {
      expect(await canPatchSubmittedReport(projectOfficerUser)).toBe(true);
      expect(isFeatureFlagEnabled).toHaveBeenCalledWith("poCanEditReport");
    });

    test("denies users without an applicable role without evaluating a flag", async () => {
      expect(await canPatchSubmittedReport(stateUser)).toBe(false);
      expect(await canPatchSubmittedReport(helpDeskUser)).toBe(false);
      expect(await canPatchSubmittedReport(internalUser)).toBe(false);
      expect(isFeatureFlagEnabled).not.toHaveBeenCalled();
    });

    test("denies an eligible role when its feature flag is disabled", async () => {
      vi.mocked(isFeatureFlagEnabled).mockResolvedValue(false);

      expect(await canPatchSubmittedReport(adminUser)).toBe(false);
    });
  });

  describe("canWriteComments", () => {
    test("should allow admins, approvers, and project officers", () => {
      expect(canWriteComments(adminUser, "AL")).toBe(true);
      expect(canWriteComments(approverUser, "AL")).toBe(true);
      expect(canWriteComments(projectOfficerUser, "AL")).toBe(true);
    });

    test("should allow state users for only their state", () => {
      expect(canWriteComments(stateUser, "CO")).toBe(true);
      expect(canWriteComments(stateUser, "AL")).toBe(false);
    });

    test("should not allow help desk and internal users", () => {
      expect(canWriteComments(helpDeskUser, "AL")).toBe(false);
      expect(canWriteComments(internalUser, "AL")).toBe(false);
    });
  });

  describe("canReadInternalComments", () => {
    test("should allow admins, approvers, and project officers", () => {
      expect(canReadInternalComments(adminUser)).toBe(true);
      expect(canReadInternalComments(approverUser)).toBe(true);
      expect(canReadInternalComments(projectOfficerUser)).toBe(true);
    });

    test("should not allow state users, help desk, and internal users", () => {
      expect(canReadInternalComments(stateUser)).toBe(false);
      expect(canReadInternalComments(helpDeskUser)).toBe(false);
      expect(canReadInternalComments(internalUser)).toBe(false);
    });
  });

  describe("canReadAnyReport", () => {
    test("should allow admins, approvers, project officers, help desk, internal user", () => {
      expect(canReadAnyReport(adminUser)).toBe(true);
      expect(canReadAnyReport(approverUser)).toBe(true);
      expect(canReadAnyReport(projectOfficerUser)).toBe(true);
      expect(canReadAnyReport(helpDeskUser)).toBe(true);
      expect(canReadAnyReport(internalUser)).toBe(true);
    });

    test("should not allow state users", () => {
      expect(canReadAnyReport(stateUser)).toBe(false);
    });
  });

  describe("canCreateSurvey", () => {
    test("should allow state users", () => {
      expect(canCreateSurvey(stateUser)).toBe(true);
    });

    test("should not allow admins, approvers, project officers, help desk, internal user", () => {
      expect(canCreateSurvey(adminUser)).toBe(false);
      expect(canCreateSurvey(approverUser)).toBe(false);
      expect(canCreateSurvey(projectOfficerUser)).toBe(false);
      expect(canCreateSurvey(helpDeskUser)).toBe(false);
      expect(canCreateSurvey(internalUser)).toBe(false);
    });
  });

  describe("canModifyNotificationRecipients", () => {
    test("should allow approvers", () => {
      expect(canModifyNotificationRecipients(approverUser)).toBe(true);
    });

    test("should not allow state users, help desk, internal users, project officers, and admins", () => {
      expect(canReleaseReport(stateUser)).toBe(false);
      expect(canReleaseReport(helpDeskUser)).toBe(false);
      expect(canReleaseReport(internalUser)).toBe(false);
      expect(canModifyNotificationRecipients(adminUser)).toBe(false);
      expect(canModifyNotificationRecipients(projectOfficerUser)).toBe(false);
    });
  });

  describe("canRequestZip", () => {
    const reportZipBody = {
      type: ZipRequestTypes.REPORT,
      report: {
        state: "CO" as StateAbbr,
        reportType: ReportType.RHTP,
        id: "report-123",
      },
    };

    const oasfZipBody = {
      type: ZipRequestTypes.OBLIGATED_AND_SPENT_FUNDS,
      state: "CO",
      reportSubTypeKeys: ["A1"],
    };
    test("state user is allowed to get zip for their state report", () => {
      expect(canRequestZip(reportZipBody, stateUser)).toBe(true);
    });
    test("state user is not allowed to get zip for other state report", () => {
      const reportZipBodyStateMismatch = structuredClone(reportZipBody);
      reportZipBodyStateMismatch.report.state = "AK";
      expect(canRequestZip(reportZipBodyStateMismatch, stateUser)).toBe(false);
    });
    test("any other user is allowed to get the zip for a state report", () => {
      expect(canRequestZip(reportZipBody, adminUser)).toBe(true);
      expect(canRequestZip(reportZipBody, helpDeskUser)).toBe(true);
      expect(canRequestZip(reportZipBody, approverUser)).toBe(true);
      expect(canRequestZip(reportZipBody, internalUser)).toBe(true);
      expect(canRequestZip(reportZipBody, projectOfficerUser)).toBe(true);
    });

    test("admin user can get zip for an obligated and spent funds request", () => {
      expect(canRequestZip(oasfZipBody, adminUser)).toBe(true);
    });

    test("all other users cannot get zip for an obligated and spent funds request", () => {
      expect(canRequestZip(oasfZipBody, stateUser)).toBe(false);
      expect(canRequestZip(oasfZipBody, helpDeskUser)).toBe(false);
      expect(canRequestZip(oasfZipBody, approverUser)).toBe(false);
      expect(canRequestZip(oasfZipBody, internalUser)).toBe(false);
      expect(canRequestZip(oasfZipBody, projectOfficerUser)).toBe(false);
    });
  });
});
