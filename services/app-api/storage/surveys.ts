import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { createClient } from "./dynamo/dynamodb-lib";
import { SurveyData } from "@rhtp/shared";

const surveyTableName = process.env.SurveysTable;
const client = createClient();

export const putSurvey = async (survey: SurveyData) => {
  await client.send(
    new PutCommand({
      TableName: surveyTableName,
      Item: survey,
    })
  );
};
