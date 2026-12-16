import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
  cleanup,
} from "@testing-library/react";
import { fetchAuthSession } from "aws-amplify/auth";
import { Timeout } from "components";
import { IDLE_WINDOW, PROMPT_AT } from "../../constants";
import {
  apiLib,
  getExpiration,
  initAuthManager,
  UserContext,
  useStore,
} from "utils";
import { testA11y } from "utils/testing/commonTests";
import { RouterWrappedComponent } from "utils/testing/mockRouter";
import { mockStateUserStore } from "utils/testing/setupTest";

const mockLogout = vi.fn();
const mockLoginWithIDM = vi.fn();
const mockUpdateTimeout = vi.fn();
const mockGetExpiration = vi.fn();

const mockUserContext = {
  user: undefined,
  logout: mockLogout,
  loginWithIDM: mockLoginWithIDM,
  updateTimeout: mockUpdateTimeout,
  getExpiration: mockGetExpiration,
};

const timeoutComponent = (
  <RouterWrappedComponent>
    <UserContext.Provider value={mockUserContext}>
      <Timeout />
    </UserContext.Provider>
  </RouterWrappedComponent>
);

useStore.setState(mockStateUserStore);

const token = { payload: {}, toString: () => "token" };
const session = { tokens: { idToken: token, accessToken: token } };

describe("Timeout Modal", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.clearAllMocks();
    localStorage.setItem(
      "mdctrhtp_session_exp",
      new Date(Date.now() + IDLE_WINDOW).toISOString()
    );
    vi.mocked(fetchAuthSession).mockResolvedValue(session);
    initAuthManager();
    await render(timeoutComponent);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("should become visible after some time", async () => {
    await act(async () => {
      vi.advanceTimersByTime(PROMPT_AT + 5000);
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Stay logged in" })
      ).toBeVisible();
      expect(screen.getByRole("button", { name: "Log out" })).toBeVisible();
    });
  });

  it("should close when the refresh button is clicked", async () => {
    await act(async () => {
      vi.advanceTimersByTime(PROMPT_AT + 5000);
    });
    const refreshButton = screen.getByRole("button", {
      name: "Stay logged in",
    });
    await act(async () => {
      fireEvent.click(refreshButton);
    });
    await waitFor(() => {
      const logoutButton = screen.queryByRole("button", { name: "Log out" });
      expect(refreshButton).not.toBeVisible();
      if (logoutButton) {
        expect(logoutButton).not.toBeVisible();
      }
    });
  });

  it("should close and log the user out when the logout button is clicked", async () => {
    await act(async () => {
      vi.advanceTimersByTime(PROMPT_AT + 5000);
    });
    const logoutButton = screen.getByRole("button", { name: "Log out" });
    mockLogout.mockReset();
    await act(async () => {
      await fireEvent.click(logoutButton);
    });
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it("should log the user out after some more time", async () => {
    mockLogout.mockReset();
    await act(async () => {
      vi.advanceTimersByTime(10 * IDLE_WINDOW);
    });
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it("uses autosave activity to postpone the prompt beyond the original deadline", async () => {
    for (let save = 0; save < 3; save++) {
      await act(async () => {
        vi.advanceTimersByTime(PROMPT_AT / 2);
        await apiLib.put("/autosave", {});
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(mockLogout).not.toHaveBeenCalled();
    }
    await act(async () => {
      vi.advanceTimersByTime(PROMPT_AT);
    });
    expect(screen.getByRole("dialog")).toHaveTextContent("Session timeout");
  });

  it.each(["button", "escape"])(
    "closes immediately via %s while refreshing the manager in the background",
    async (action) => {
      let resolveRefresh!: (value: typeof session) => void;
      vi.mocked(fetchAuthSession).mockReturnValueOnce(
        new Promise<typeof session>((resolve) => {
          resolveRefresh = resolve;
        })
      );
      await act(async () => {
        vi.advanceTimersByTime(PROMPT_AT + 500);
      });
      const expiration = getExpiration();
      if (action === "button") {
        fireEvent.click(screen.getByRole("button", { name: "Stay logged in" }));
      } else {
        fireEvent.keyDown(screen.getByRole("dialog"), {
          key: "Escape",
          code: "Escape",
        });
      }
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(getExpiration()).toBe(expiration);

      await act(async () => {
        resolveRefresh(session);
      });
      expect(new Date(getExpiration()).getTime()).toBeGreaterThan(
        new Date(expiration).getTime()
      );
    }
  );

  it("checks the existing expiration when returning to a suspended tab", () => {
    vi.setSystemTime(Date.now() + IDLE_WINDOW + 1000);
    fireEvent.focus(window);
    fireEvent(document, new Event("visibilitychange"));
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  describe("accessibility", () => {
    initAuthManager();
    testA11y(timeoutComponent);
  });
});
