"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import {
  applyDayPhase,
  applyMode,
  DAY_PHASE_STORAGE_KEY,
  DAY_PHASES,
  getActiveDayPhase,
  getCurrentMode,
  MODE_STORAGE_KEY,
  msUntilNextPhaseBoundary,
  readStoredChoice,
  readStoredMode,
  THEME_CHANGE_EVENT,
  writeStoredMode,
} from "@/lib/theme";
import type { DayPhase, Mode, Phase, PhaseSwitchKind } from "@/lib/theme";
import { installPhaseSwitchInput } from "@/lib/phase-switch-input";

/** Fire just after a boundary so the new phase is definitely current. */
const PHASE_BOUNDARY_BUFFER_MS = 250;

/** Cap one timer so sleep and clock drift are re-checked at least every 6h. */
const MAX_PHASE_TIMER_MS = 6 * 60 * 60 * 1000;

type Theme = {
  /**
   * False for the server render and the hydration render, true once the client
   * has read the real choice. Controls that animate between selections use it
   * to place themselves on the real one without a flight from the placeholder.
   */
  hydrated: boolean;
  mode: Mode;
  phase: Phase;
  dayPhase: DayPhase;
  setMode: (mode: Mode) => void;
  setDayPhase: (dayPhase: DayPhase) => void;
};

/**
 * Whether a ThemeProvider is above, and nothing else: its value never changes.
 * The theme itself is read from <html> by each consumer (useTheme). In a context
 * it changed right after the root hydrated, from the server's placeholder to the
 * real choice, and a context change above a part of the page that has not
 * hydrated yet (its chunk still loading) makes React throw that server markup
 * away and render it again: on a slow connection the drawer played its entrance
 * a second time (pf-3x9.154).
 */
const ThemeContext = createContext(false);

const MODES: Mode[] = ["day", "night", "auto"];
const PHASES: Phase[] = ["dawn", "day", "dusk", "night"];

/** Server render and hydration start from a stable snapshot; the client follows. */
const SERVER_SNAPSHOT = "auto:day:clock";

/**
 * The data attributes on <html> are the single source of truth: the pre-paint
 * script sets them from storage + the clock, and every change here updates them
 * before React re-reads them.
 */
function readSnapshot(): string {
  const { mode, phase, dayPhase } = document.documentElement.dataset;

  return `${MODES.find((value) => value === mode) ?? "auto"}:${
    PHASES.find((value) => value === phase) ?? "day"
  }:${DAY_PHASES.find((value) => value === dayPhase) ?? "clock"}`;
}

function subscribeNever(): () => void {
  return () => {};
}

function subscribeToTheme(onStoreChange: () => void): () => void {
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

function setMode(next: Mode): void {
  writeStoredMode(next);
  // applyMode applies the change as one crossfade and announces it; the
  // provider's theme-change listener reschedules the boundary timer, so a mode
  // change never schedules twice.
  applyMode(next);
}

function setDayPhase(next: DayPhase): void {
  applyDayPhase(next);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Auto and Day follow the clock (see phaseFor). One timer targets the next
  // phase boundary instead of polling every minute; visibility and focus
  // re-evaluate after sleep or a throttled timer.
  useEffect(() => {
    let timer: number | null = null;

    function clearTimer() {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    }

    /** When the pending boundary timer is due, to tell a late fire from a prompt one. */
    let dueAt = 0;

    function currentMode(): Mode {
      return getCurrentMode(readStoredMode);
    }

    /**
     * Re-evaluates the clock. The kind decides how the change arrives: a
     * boundary crossed while the page is watched fades slowly ("auto"); one the
     * visitor was away for (tab focus, visibility, back/forward cache) applies
     * at once, since a 4s fade would replay a change they already missed.
     */
    function refresh(kind: PhaseSwitchKind) {
      // Timers are suspended in hidden tabs; skip the work and the timer.
      if (document.hidden) {
        clearTimer();
        return;
      }

      // Dev preview routes pin a phase on <html>; the clock must not undo it.
      if (document.documentElement.dataset.phasePreview === "true") {
        clearTimer();
        return;
      }

      // applyMode announces a change itself (and re-runs the boundary timer
      // through the listener below), so this only has to keep the clock in
      // sync and schedule the next check.
      applyMode(currentMode(), new Date(), kind);

      schedule();
    }

    /** A boundary that fires long after it was due was slept through. */
    function refreshFromTimer() {
      refresh(
        Date.now() > dueAt + PHASE_BOUNDARY_BUFFER_MS ? "instant" : "auto",
      );
    }

    /**
     * Another tab changed the choice, or this page came back from the
     * back/forward cache with a stale one: follow storage. A blocked store
     * reads as null and leaves the in-memory pick alone.
     */
    function resyncFromStorage(kind: PhaseSwitchKind) {
      if (document.documentElement.dataset.phasePreview === "true") return;

      const stored = readStoredChoice();

      if (!stored) return;

      applyMode(
        stored.mode,
        new Date(),
        document.hidden ? "instant" : kind,
        stored.dayPhase,
      );
    }

    function schedule() {
      clearTimer();

      if (document.hidden) return;
      if (document.documentElement.dataset.phasePreview === "true") return;

      const nextMode = currentMode();

      // Night never leaves night; only Auto and Day follow the clock. A pinned
      // Day phase has no boundary either: it stays put until the pin changes.
      if (nextMode === "night") return;
      if (nextMode === "day" && getActiveDayPhase() !== "clock") return;

      const delay = Math.min(
        msUntilNextPhaseBoundary(new Date(), nextMode) +
          PHASE_BOUNDARY_BUFFER_MS,
        MAX_PHASE_TIMER_MS,
      );

      dueAt = Date.now() + delay;
      timer = window.setTimeout(() => {
        timer = null;
        refreshFromTimer();
      }, delay);
    }

    const onVisibilityChange = () => {
      if (document.hidden) clearTimer();
      else refresh("instant");
    };
    const onFocus = () => refresh("instant");
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;

      resyncFromStorage("instant");
      refresh("instant");
    };
    const onStorage = (event: StorageEvent) => {
      // A null key is a clear() in another tab.
      if (
        event.key !== null &&
        event.key !== MODE_STORAGE_KEY &&
        event.key !== DAY_PHASE_STORAGE_KEY
      ) {
        return;
      }

      // A pick made in another tab arrives like a click: quick, not seconds.
      resyncFromStorage("click");
    };
    const onThemeChange = () => schedule();
    const stopInput = installPhaseSwitchInput();

    refresh("instant");

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("storage", onStorage);
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);

    return () => {
      clearTimer();
      stopInput();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
    };
  }, []);

  return <ThemeContext value={true}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  if (!useContext(ThemeContext)) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }

  const snapshot = useSyncExternalStore(
    subscribeToTheme,
    readSnapshot,
    () => SERVER_SNAPSHOT,
  );
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const [mode, phase, dayPhase] = snapshot.split(":") as [
    Mode,
    Phase,
    DayPhase,
  ];

  return { hydrated, mode, phase, dayPhase, setMode, setDayPhase };
}
