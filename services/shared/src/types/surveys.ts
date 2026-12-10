export type SurveyData = {
  key?: string;
  createdAt?: string;
  user?: string;
  reportId: string;
  responses: { label: string; answer: string }[];
};
