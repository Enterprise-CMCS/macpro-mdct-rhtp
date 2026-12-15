import { Hub } from "aws-amplify/utils";
import { sub } from "date-fns";

vi.mock("aws-amplify/utils", () => ({
  Hub: { listen: vi.fn() },
}));

let initAuthManager: typeof import("./authLifecycle").initAuthManager;
let updateTimeout: typeof import("./authLifecycle").updateTimeout;
let getExpiration: typeof import("./authLifecycle").getExpiration;
let refreshCredentials: typeof import("./authLifecycle").refreshCredentials;

describe("utils/auth", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(Hub.listen).mockReset();
    vi.resetModules();
    ({ initAuthManager, updateTimeout, getExpiration, refreshCredentials } =
      await import("./authLifecycle.js"));
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
  });

  describe("Test AuthManager Init", () => {
    test("Initializing when past expiration will require a new login", async () => {
      // Set an initial time, because test runs too fast to have different timestamps
      const expired = sub(Date.now(), {
        days: 5,
      }).toDateString();
      localStorage.setItem("mdctrhtp_session_exp", expired);

      initAuthManager();
      initAuthManager();
      expect(Hub.listen).toHaveBeenCalledTimes(1);
      const clearedTime = localStorage.getItem("mdctrhtp_session_exp");
      expect(clearedTime).toEqual(null);
    });
  });

  describe("Test AuthManager", () => {
    beforeEach(() => {
      // Auth manager has a debounce that runs for 2s every time it updates
      vi.useFakeTimers();
      initAuthManager();
      vi.runAllTimers();
    });

    test("updateTimeout", () => {
      const currentTime = Date.now();
      updateTimeout();
      vi.runAllTimers(); // Dodge 2 second debounce, get the updated timestamp

      const savedTime = localStorage.getItem("mdctrhtp_session_exp");
      expect(new Date(savedTime!).valueOf()).toBeGreaterThanOrEqual(
        new Date(currentTime).valueOf()
      );
    });

    test("getExpiration and refreshCredentials", async () => {
      // Set an initial time, because vi runs too fast to have different timestamps
      const initialExpiration = sub(Date.now(), { seconds: 5 }).toString();
      localStorage.setItem("mdctrhtp_session_exp", initialExpiration);
      await refreshCredentials();
      vi.runAllTimers(); // Dodge 2 second debounce, get the updated timestamp

      // Check that the new timestamp is updated
      const storedExpiration = getExpiration();
      expect(storedExpiration).not.toEqual(initialExpiration);
      expect(new Date(storedExpiration!).valueOf()).toBeGreaterThan(
        new Date(initialExpiration).valueOf()
      );
    });
    test("getExpiration returns an empty string if nothing is set", async () => {
      localStorage.removeItem("mdctrhtp_session_exp");

      const storedExpiration = getExpiration();
      expect(storedExpiration).toEqual("");
    });
  });

  describe("Test AuthManager Hub Integration", () => {
    let spy = vi.spyOn(localStorage.__proto__, "setItem");

    afterEach(() => {
      spy.mockClear();
    });
    test("Listens for auth events", () => {
      Hub.listen = vi
        .fn()
        .mockImplementation((channel: string, callback: any) => {
          callback({ payload: { event: "signedIn" } });
        });
      initAuthManager();
      expect(localStorage.setItem).toHaveBeenCalled();
    });

    test("Ignore unrelated auth events", () => {
      const currentTime = Date.now();
      Hub.listen = vi
        .fn()
        .mockImplementation((channel: string, callback: any) => {
          callback({ payload: { event: "nonExistantEvent" } });
        });
      initAuthManager();
      expect(localStorage.setItem).not.toHaveBeenCalled();
      vi.runAllTimers();
      const savedTime = localStorage.getItem("mdctrhtp_session_exp");
      expect(new Date(savedTime!).valueOf()).toBeGreaterThanOrEqual(
        new Date(currentTime).valueOf()
      );
    });
  });
});
