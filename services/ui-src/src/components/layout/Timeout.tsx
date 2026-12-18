import { useContext, useEffect, useRef, useState } from "react";
import {
  Button,
  Modal,
  ModalHeader,
  ModalOverlay,
  ModalBody,
  ModalFooter,
  ModalContent,
  Text,
} from "@chakra-ui/react";
import { useLocation } from "react-router";
import {
  calculateRemainingSeconds,
  getExpiration,
  refreshCredentials,
  updateTimeout,
  UserContext,
} from "utils";
import { PROMPT_AT, IDLE_WINDOW } from "../../constants";

export const Timeout = () => {
  const context = useContext(UserContext);
  const { logout } = context;
  const [timeLeft, setTimeLeft] = useState((IDLE_WINDOW - PROMPT_AT) / 1000);
  const [showTimeout, setShowTimeout] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const isRefreshing = useRef(false);
  const updateTextIntervalId = useRef<number | undefined>(undefined);
  const isLoggingOut = useRef(false);
  const location = useLocation();

  useEffect(() => {
    updateTimeout();
  }, [location]);

  useEffect(() => {
    const handleLogout = () => {
      if (isLoggingOut.current) return;
      isLoggingOut.current = true;
      window.clearInterval(updateTextIntervalId.current);
      updateTextIntervalId.current = undefined;
      logout();
    };

    const checkTimeout = () => {
      if (isLoggingOut.current) return;
      const expiration = getExpiration();
      if (!expiration) return;
      const remaining = new Date(expiration).getTime() - Date.now();
      if (!Number.isFinite(remaining)) {
        console.error("Invalid session expiration:", expiration);
        handleLogout();
      } else if (remaining <= 0) {
        handleLogout();
      } else {
        setTimeLeft(calculateRemainingSeconds(expiration));
        setShowTimeout(
          !isRefreshing.current && remaining <= IDLE_WINDOW - PROMPT_AT
        );
      }
    };

    updateTextIntervalId.current = window.setInterval(checkTimeout, 500);
    checkTimeout();
    window.addEventListener("focus", checkTimeout);
    document.addEventListener("visibilitychange", checkTimeout);
    return () => {
      window.clearInterval(updateTextIntervalId.current);
      updateTextIntervalId.current = undefined;
      window.removeEventListener("focus", checkTimeout);
      document.removeEventListener("visibilitychange", checkTimeout);
    };
  }, []);

  const refreshAuth = () => {
    if (isRefreshing.current) return;
    isRefreshing.current = true;
    setShowTimeout(false);
    setRefreshError(false);
    refreshCredentials()
      .catch((error) => {
        console.error("Unable to refresh session:", error);
        setRefreshError(true);
        setShowTimeout(true);
      })
      .finally(() => {
        isRefreshing.current = false;
      });
  };

  const formatTime = (time: number) => {
    return `${Math.floor(time)} seconds`;
  };

  return (
    <Modal isOpen={showTimeout} onClose={refreshAuth}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Session timeout</ModalHeader>
        <ModalBody>
          <Text>
            Due to inactivity, you will be logged out in {formatTime(timeLeft)}.
            Choose to stay logged in or log out. Otherwise, you will be logged
            out automatically.
          </Text>
          {refreshError && (
            <Text color="error">
              Error refreshing credentials. Please try again.
            </Text>
          )}
        </ModalBody>
        <ModalFooter>
          <Button onClick={refreshAuth} type="submit">
            Stay logged in
          </Button>
          <Button onClick={logout} type="submit" variant="outline">
            Log out
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
