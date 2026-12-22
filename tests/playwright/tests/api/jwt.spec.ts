import { test, expect } from "@playwright/test";
import { stateAbbreviation } from "../../utils/consts";
import {
  authenticatedRawRequest,
  buildForgedJwt,
  getStateUserToken,
  requestWithCustomToken,
} from "../../utils/requests";

const path = `/reports/RHTP/${stateAbbreviation}`;

test.describe("Authentic JWT", () => {
  test("should return a 200 for a state user's own reports", async () => {
    const response = await authenticatedRawRequest("GET", path);
    expect(response.status).toBe(200);
  });
});

test.describe("Forged JWT", () => {
  test("should return a 401 for a state user with a forged admin role", async () => {
    const token = await getStateUserToken();
    const response = await requestWithCustomToken(
      "GET",
      path,
      buildForgedJwt(token)
    );
    expect(response.status).toBe(401);
  });
});

test.describe("Cross-state access", () => {
  test("should return a 403 when a state user tries to access another state's reports", async () => {
    const otherState = stateAbbreviation.toUpperCase() === "TX" ? "SC" : "TX";
    const response = await authenticatedRawRequest(
      "GET",
      `/reports/RHTP/${otherState}`
    );
    expect(response.status).toBe(403);
  });
});
