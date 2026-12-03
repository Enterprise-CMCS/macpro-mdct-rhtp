import { handler } from "../../libs/handler-lib";
import { emptyParser } from "../../libs/param-lib";
import { ok, forbidden } from "../../libs/response-lib";
import { randomUUID } from "node:crypto";
import { putSurvey } from "../../storage/surveys";
import { SurveyData } from "@rhtp/shared";
import { error } from "../../utils/constants";
import { canCreateSurvey } from "../../utils/authorization";

export const createSurvery = handler(emptyParser, async (request) => {
  const user = request.user;
  const currentTime = new Date().toISOString();

  if (!canCreateSurvey(user)) {
    return forbidden(error.UNAUTHORIZED);
  }

  const newSurvey = {
    ...(request.body as SurveyData),
    key: randomUUID(),
    createdAt: currentTime,
    user: user.email,
  };

  await putSurvey(newSurvey);

  return ok(newSurvey);
});
