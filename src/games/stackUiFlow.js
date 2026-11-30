export const MAX_NAME_LENGTH = 16;
export const NAME_PATTERN = /^[A-Za-z0-9 _.-]{1,16}$/;
export const TUTORIAL_ACK_KEY = "kjv_stack_tutorial_seen";

export function normalizePlayerName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function isValidPlayerName(value) {
  const normalized = normalizePlayerName(value);
  return (
    normalized.length > 0 &&
    normalized.length <= MAX_NAME_LENGTH &&
    NAME_PATTERN.test(normalized)
  );
}

export function resolveStartGameIntent({ playerName, hasSeenTutorial }) {
  const normalized = normalizePlayerName(playerName);

  if (!isValidPlayerName(normalized)) {
    return {
      action: "invalid_name",
      cleanedName: normalized,
      error: "Use 1-16 letters, numbers, spaces, _, -, or .",
    };
  }

  if (!hasSeenTutorial) {
    return {
      action: "open_onboarding",
      cleanedName: normalized,
      error: "",
    };
  }

  return {
    action: "start_immediately",
    cleanedName: normalized,
    error: "",
  };
}

export function isGameplayPaused({ status, activeModal }) {
  return status === "playing" && Boolean(activeModal);
}
