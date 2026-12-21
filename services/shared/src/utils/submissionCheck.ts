import { Report } from "../types/reports";

// if the user is a state user, they must also be the AOR or PIPD based on their email
export const userCanSubmit = (report: Report, userEmail: string) => {
  const allowedEmails: string[] = [];
  const generalInformationPage = report.pages.find(
    (page) => page.id === "general-information"
  );
  if (!generalInformationPage) return false;
  const aorEmailField = generalInformationPage.elements?.find(
    (element) => element.id === "aor-email"
  );
  const pipdEmailField = generalInformationPage.elements?.find(
    (element) => element.id === "pipd-email"
  );
  if (aorEmailField && "answer" in aorEmailField && aorEmailField.answer) {
    allowedEmails.push(
      (aorEmailField.answer as string).toLowerCase().replaceAll(".", "")
    );
  }
  if (pipdEmailField && "answer" in pipdEmailField && pipdEmailField.answer) {
    allowedEmails.push(
      (pipdEmailField.answer as string).toLowerCase().replaceAll(".", "")
    );
  }
  return allowedEmails.includes(userEmail.toLowerCase().replaceAll(".", ""));
};
