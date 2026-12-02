import { handler } from "../../libs/handler-lib";
import { emptyParser } from "../../libs/param-lib";
import { ok } from "../../libs/response-lib";
import { randomUUID } from "node:crypto";
import { putSurvey } from "../../storage/surveys";
import { SurveyData } from "@rhtp/shared";

export const createSurvery = handler(emptyParser, async (request) => {
  const user = request.user;
  const currentTime = new Date().toISOString();

  const newSurvey = {
    ...(request.body as SurveyData),
    key: randomUUID(),
    createdAt: currentTime,
    user: user.email,
  };

  await putSurvey(newSurvey);

  return ok(newSurvey);
});
