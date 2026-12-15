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
  refreshCredentials,
  updateTimeout,
  UserContext,
} from "utils";
import { PROMPT_AT, IDLE_WINDOW } from "../../constants";
import { add } from "date-fns";

export const Timeout = () => {
  const context = useContext(UserContext);
  const { logout } = context;
  const [timeLeft, setTimeLeft] = useState((IDLE_WINDOW - PROMPT_AT) / 1000);
  const [showTimeout, setShowTimeout] = useState(false);
  const timeoutPromptId = useRef<number | undefined>(undefined);
  const timeoutForceId = useRef<number | undefined>(undefined);
  const updateTextIntervalId = useRef<number | undefined>(undefined);
  const location = useLocation();

  useEffect(() => {
    setTimer();
    return () => {
      clearTimers();
    };
  }, [location]);

  const setTimer = () => {
    const expiration = add(new Date(), {
      seconds: IDLE_WINDOW / 1000,
    });
    clearTimers();
    updateTimeout();
    setShowTimeout(false);

    // Set the initial timer for when a prompt appears
    timeoutPromptId.current = window.setTimeout(() => {
      // Once the prompt appears, set timers for logging out, and for updating text on screen
      setTimeLeft(calculateRemainingSeconds(expiration));
      setShowTimeout(true);
      timeoutForceId.current = window.setTimeout(
        handleLogout,
        IDLE_WINDOW - PROMPT_AT
      );
      updateTextIntervalId.current = window.setInterval(() => {
        setTimeLeft(calculateRemainingSeconds(expiration));
      }, 500);
    }, PROMPT_AT);
  };

  const clearTimers = () => {
    console.log("Clearing timers");
    console.log("timeoutPromptId:", timeoutPromptId.current);
    console.log("timeoutForceId:", timeoutForceId.current);
    console.log("updateTextIntervalId:", updateTextIntervalId.current);
    window.clearTimeout(timeoutPromptId.current);
    window.clearTimeout(timeoutForceId.current);
    window.clearInterval(updateTextIntervalId.current);
    timeoutPromptId.current = undefined;
    timeoutForceId.current = undefined;
    updateTextIntervalId.current = undefined;
  };

  const handleLogout = () => {
    clearTimers();
    logout();
  };

  const refreshAuth = () => {
    setShowTimeout(false);
    setTimer();
    refreshCredentials();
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
        </ModalBody>
        <ModalFooter>
          <Button onClick={refreshAuth} type="submit">
            Stay logged in
          </Button>
          <Button onClick={handleLogout} type="submit" variant="outline">
            Log out
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
