export type TutorialPhase = "dashboard" | "settings";

export interface TutorialState {
  active: boolean;
  phase: TutorialPhase;
  step: number;
}

export const TUTORIAL_STORAGE_KEY = "easynote_guided_tutorial_v1";

export function readTutorialState(): TutorialState | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as TutorialState;
    if (
      typeof parsed?.active === "boolean" &&
      (parsed?.phase === "dashboard" || parsed?.phase === "settings") &&
      typeof parsed?.step === "number"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeTutorialState(state: TutorialState) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(state));
}

export function clearTutorialState() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TUTORIAL_STORAGE_KEY);
}
