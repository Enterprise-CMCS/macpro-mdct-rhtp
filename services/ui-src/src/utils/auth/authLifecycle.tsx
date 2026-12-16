import { fetchAuthSession, signOut } from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";
import { IDLE_WINDOW } from "../../constants";
import { isBefore, addMilliseconds } from "date-fns";

let authManager: AuthManager;

/**
 * Singleton service for tracking auth events and emitting any relevant actions to store
 * Tracks login/timeouts
 */
class AuthManager {
  updateTimeout = () => {
    const expiration = getExpiration();
    if (expiration && isBefore(Date.now(), new Date(expiration))) {
      this.setExpiration();
    }
  };

  constructor() {
    // Force users with stale tokens > then the timeout to log in for a fresh session
    const expiration = localStorage.getItem("mdctrhtp_session_exp");
    const isExpired =
      expiration &&
      isBefore(new Date(expiration).valueOf(), Date.now().valueOf());
    if (isExpired) {
      localStorage.removeItem("mdctrhtp_session_exp");
      signOut().then(() => {
        window.location.href = "/";
      });
    }

    Hub.listen("auth", (data) => {
      const { payload } = data;
      this.onHubEvent(payload);
    });
    if (!expiration) {
      this.setExpiration();
    }
  }

  /**
   * Track sign in events for users that log out and back in
   */
  onHubEvent(payload: any) {
    switch (payload.event) {
      case "signedIn":
        this.setExpiration();
        break;
      case "signedOut":
        localStorage.removeItem("mdctrhtp_session_exp");
        break;
      default:
        break;
    }
  }

  /**
   * Extend the inactivity deadline only after credentials refresh successfully.
   */
  refreshCredentials = async () => {
    const { tokens } = await fetchAuthSession({ forceRefresh: true });
    if (!tokens?.idToken) {
      throw new Error("Missing tokens auth session.");
    }
    const expiration = getExpiration();
    if (!expiration || !isBefore(Date.now(), new Date(expiration))) {
      throw new Error("Session has expired. Please log in again.");
    }
    this.setExpiration();
  };

  /**
   * Store the single inactivity deadline used by the timeout prompt.
   */
  setExpiration = () => {
    const expiration = addMilliseconds(new Date(), IDLE_WINDOW).toString();
    localStorage.setItem("mdctrhtp_session_exp", expiration);
  };
}

export const initAuthManager = () => {
  if (!authManager) {
    authManager = new AuthManager();
  }
};

export const refreshCredentials = async () => {
  await authManager.refreshCredentials();
  return localStorage.getItem("mdctrhtp_session_exp");
};

export const updateTimeout = () => {
  authManager.updateTimeout();
};

export const getExpiration = () => {
  return localStorage.getItem("mdctrhtp_session_exp") || "";
};
