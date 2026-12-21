import { logger } from "../../libs/debug-lib";
import { handler } from "../../libs/handler-lib";
import { parseReportParameters } from "../../libs/param-lib";
import { badRequest, forbidden, ok } from "../../libs/response-lib";
import { putReport } from "../../storage/reports";
import { Report, ReportStatus, userCanSubmit, UserRoles } from "@rhtp/shared";
import { canWriteState, isAdminUser } from "../../utils/authorization";
import { error } from "../../utils/constants";
import { validateReportPayload } from "../../utils/reportValidation";
import { sendEmail } from "../../utils/notifications/email";
import { isFeatureFlagEnabled } from "../../utils/featureFlags";

export const submitReport = handler(parseReportParameters, async (request) => {
  const { reportType, state, id } = request.parameters;
  const user = request.user;

  if (!canWriteState(user, state)) {
    return forbidden(error.UNAUTHORIZED);
  }

  if (!request?.body) {
    return badRequest("Invalid request");
  }

  // get the report that's being submitted
  const report = request.body as Report;
  if (
    reportType !== report.type ||
    state !== report.state ||
    id !== report.id
  ) {
    return badRequest("Invalid request");
  }

  // collect the user info of the submitter
  report.status = isAdminUser(user)
    ? ReportStatus.PO_SUBMITTED
    : ReportStatus.SUBMITTED;
  report.lastEdited = Date.now();
  report.lastEditedBy = user.fullName;
  report.lastEditedByEmail = user.email;
  report.submitted = Date.now();
  report.submissionDates = [
    ...(report.submissionDates || []),
    {
      submitted: report.submitted,
    },
  ];
  report.submittedBy = user.fullName;
  report.submittedByEmail = user.email;
  report.submissionCount += 1;

  let validatedPayload: Report | undefined;
  try {
    validatedPayload = await validateReportPayload(report);
  } catch (error) {
    logger.error(error);
    return badRequest("Invalid request");
  }

  const emailRestrictedSubmission = await isFeatureFlagEnabled(
    "emailRestrictedSubmission"
  );
  if (
    emailRestrictedSubmission &&
    user.role === UserRoles.STATE_USER &&
    !userCanSubmit(validatedPayload, user.email)
  ) {
    return forbidden(error.UNAUTHORIZED);
  }

  // save the report that's being submitted (with the new information on top of it)
  await putReport(validatedPayload);
  await sendEmail({ state, user, reportId: report.id });

  return ok(validatedPayload);
});
