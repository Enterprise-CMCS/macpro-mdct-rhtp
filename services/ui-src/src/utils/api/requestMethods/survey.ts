import { apiLib } from "utils";
import { getRequestHeaders } from "./getRequestHeaders";
import { SurveyData } from "@rhtp/shared";

export const createSurvey = async (surveyData: SurveyData) => {
  const requestHeaders = await getRequestHeaders();
  const options = {
    headers: { ...requestHeaders },
    body: { ...surveyData },
  };

  return await apiLib.post<SurveyData>("/surveys", options);
};
