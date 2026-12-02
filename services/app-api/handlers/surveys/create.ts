import { handler } from "../../libs/handler-lib";
import { emptyParser } from "../../libs/param-lib";
import { error } from "../../utils/constants";
import { ok, forbidden } from "../../libs/response-lib";
import { canWriteBanner } from "../../utils/authorization";
import { randomUUID } from "node:crypto";
import { putSurvey } from "../../storage/surveys";
import { SurveyData } from "@rhtp/shared";

export const createSurvery = handler(emptyParser, async (request) => {
  const user = request.user;

  if (!canWriteBanner(user)) {
    return forbidden(error.UNAUTHORIZED);
  }

  const currentTime = new Date().toISOString();

  const newSurvey = {
    ...(request.body as SurveyData),
    key: randomUUID(),
    createdAt: currentTime,
    user: user.fullName,
  };

  await putSurvey(newSurvey);

  return ok(newSurvey);
});
