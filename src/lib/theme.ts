export type Mode = "day" | "night" | "auto";

export type Phase = "dawn" | "day" | "dusk" | "night";

/**
 * Day mode either follows the clock ("clock", the historical behaviour) or
 * pins one light phase. Night and Auto ignore it, but the choice is kept so
 * Day comes back to it.
 */
export type DayPhase = "clock" | "dawn" | "day" | "dusk";

export const DAY_PHASES: readonly DayPhase[] = ["clock", "dawn", "day", "dusk"];

/**
 * The stored choice keeps the original key so existing visitors are migrated
 * rather than reset: "light" becomes "day", "dark" becomes "night", and
 * anything missing or unknown becomes "auto".
 */
export const MODE_STORAGE_KEY = "theme";

/** Separate key: the Day-phase choice survives mode changes. */
export const DAY_PHASE_STORAGE_KEY = "theme-day-phase";

/** Hour at which each phase starts (local time, 24h clock). */
export const PHASE_STARTS = {
  dawn: 5,
  day: 8,
  dusk: 17,
  night: 20,
} as const;

/**
 * In Day mode the night hours mirror back onto their neighbours rather than
 * staying on dusk: 20–2 reads as day, 2–5 reads as dawn.
 */
const DAY_MIRROR_DAWN_START = 2;

const LEGACY_MODES: Record<string, Mode> = {
  day: "day",
  night: "night",
  auto: "auto",
  light: "day",
  dark: "night",
};

function isMode(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(LEGACY_MODES, value);
}

function isDayPhase(value: string): value is DayPhase {
  return (DAY_PHASES as readonly string[]).includes(value);
}

/**
 * Phase for an hour of the local clock.
 *
 * - auto: dawn 5–8, day 8–17, dusk 17–20, night 20–5.
 * - day: a light theme that still follows the clock and never shows night;
 *   20–2 mirrors back to day and 2–5 mirrors back to dawn, so every change
 *   lands on a neighbouring phase (02–08 is continuous dawn). A pinned
 *   `dayPhase` replaces the clock entirely.
 * - night: always night.
 *
 * Night and Auto ignore `dayPhase`: only Day mode can pin a phase.
 */
export function phaseForHour(
  hour: number,
  mode: Mode = "auto",
  dayPhase: DayPhase = "clock",
): Phase {
  if (mode === "day" && dayPhase !== "clock") {
    return dayPhase;
  }

  const h = ((Math.floor(hour) % 24) + 24) % 24;

  if (mode === "night") {
    return "night";
  }

  if (h >= PHASE_STARTS.dawn && h < PHASE_STARTS.day) {
    return "dawn";
  }

  if (h >= PHASE_STARTS.day && h < PHASE_STARTS.dusk) {
    return "day";
  }

  if (h >= PHASE_STARTS.dusk && h < PHASE_STARTS.night) {
    return "dusk";
  }

  if (mode === "auto") {
    return "night";
  }

  return h >= DAY_MIRROR_DAWN_START && h < PHASE_STARTS.dawn ? "dawn" : "day";
}

/** Phase for a moment in the visitor's local time zone. */
export function phaseFor(
  date: Date = new Date(),
  mode: Mode = "auto",
  dayPhase: DayPhase = "clock",
): Phase {
  return phaseForHour(date.getHours(), mode, dayPhase);
}

/** Hours where the Auto phase can change. */
const PHASE_BOUNDARY_HOURS = [
  PHASE_STARTS.dawn,
  PHASE_STARTS.day,
  PHASE_STARTS.dusk,
  PHASE_STARTS.night,
];

/** Day mode also mirrors 20–2 back to day, so 2:00 hands day back to dawn. */
const DAY_BOUNDARY_HOURS = [
  DAY_MIRROR_DAWN_START,
  PHASE_STARTS.day,
  PHASE_STARTS.dusk,
  PHASE_STARTS.night,
];

/**
 * Milliseconds until the next phase boundary on the local clock.
 *
 * The boundary is built as a local `Date`, so DST shifts are included instead
 * of adding a fixed number of hours. At an exact boundary the following one is
 * returned. Day mode has its own boundary set because of the 2:00 mirror.
 */
export function msUntilNextPhaseBoundary(
  date: Date = new Date(),
  mode: Mode = "auto",
): number {
  const hours = mode === "day" ? DAY_BOUNDARY_HOURS : PHASE_BOUNDARY_HOURS;

  for (let dayOffset = 0; dayOffset <= 1; dayOffset += 1) {
    for (const hour of hours) {
      const boundary = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate() + dayOffset,
        hour,
        0,
        0,
        0,
      );

      if (boundary.getTime() > date.getTime()) {
        return boundary.getTime() - date.getTime();
      }
    }
  }

  // Tomorrow always has a later boundary; kept for exhaustiveness.
  return 0;
}

/** Maps a raw storage value onto a mode, migrating the old light/dark pair. */
export function parseStoredMode(value: unknown): Mode {
  if (typeof value !== "string" || !isMode(value)) {
    return "auto";
  }

  return LEGACY_MODES[value];
}

/**
 * Reads the persisted choice. Storage can throw (private mode, blocked
 * storage); a failed read falls back to Auto.
 */
export function readStoredMode(): Mode {
  try {
    return parseStoredMode(window.localStorage.getItem(MODE_STORAGE_KEY));
  } catch {
    return "auto";
  }
}

/**
 * Persists the choice. Storage can throw; a failed write must never break the
 * session.
 */
export function writeStoredMode(mode: Mode): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Intentionally ignored: the in-memory choice still applies.
  }
}

/** Maps a raw storage value onto a Day phase; anything unknown is "clock". */
export function parseStoredDayPhase(value: unknown): DayPhase {
  if (typeof value !== "string" || !isDayPhase(value)) {
    return "clock";
  }

  return value;
}

/**
 * Reads the persisted Day-phase pin. A missing value, an unknown value or
 * blocked storage all mean the default: follow the clock.
 */
export function readStoredDayPhase(): DayPhase {
  try {
    return parseStoredDayPhase(
      window.localStorage.getItem(DAY_PHASE_STORAGE_KEY),
    );
  } catch {
    return "clock";
  }
}

/** Persists the Day-phase pin; a failed write must never break the session. */
export function writeStoredDayPhase(dayPhase: DayPhase): void {
  try {
    window.localStorage.setItem(DAY_PHASE_STORAGE_KEY, dayPhase);
  } catch {
    // Intentionally ignored: the in-memory choice still applies.
  }
}

/**
 * Both stored choices, for a resync after another tab changed them or the page
 * came back from the back/forward cache. Null when storage cannot be read: a
 * blocked store must not look like a cleared choice and reset the pick that is
 * only held in memory.
 */
export function readStoredChoice(): { mode: Mode; dayPhase: DayPhase } | null {
  try {
    return {
      mode: parseStoredMode(window.localStorage.getItem(MODE_STORAGE_KEY)),
      dayPhase: parseStoredDayPhase(
        window.localStorage.getItem(DAY_PHASE_STORAGE_KEY),
      ),
    };
  } catch {
    return null;
  }
}

/**
 * Applies one phase to the document without consulting the clock, deriving
 * `.dark` so anything still keyed off the class follows. Dev previews use this
 * to pin a phase; production code goes through `applyMode`.
 */
export function applyPhase(
  phase: Phase,
  kind: PhaseSwitchKind = "click",
): void {
  const root = document.documentElement;

  commitPhaseSwitch(kind, { phase }, () => {
    root.dataset.phase = phase;
    writeThemeColor(phase);
    root.classList.toggle("dark", phase === "night");
  });
}

/**
 * The browser chrome colour (status bar, Android toolbar) per phase: the page's
 * --surface, so the bar matches the site's theme, not the OS setting
 * (pf-h2p.32.6). --surface is neutral-200 in Dawn, Day and Dusk and
 * neutral-700 in Night (globals.css). THEME_INIT_SCRIPT adds the one
 * <meta name="theme-color"> before paint from the same table (theme-script.ts);
 * keep the two in sync.
 */
export const THEME_COLOR: Readonly<Record<Phase, string>> = {
  dawn: "#e5e5e5",
  day: "#e5e5e5",
  dusk: "#e5e5e5",
  night: "#0d0d0d",
};

/** Points the theme-color meta at the phase's surface. */
export function writeThemeColor(phase: Phase): void {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLOR[phase]);
}

/** Event every theme mutation dispatches; ThemeProvider subscribes to it. */
export const THEME_CHANGE_EVENT = "portfolio:theme-change";

/**
 * True while a theme crossfade is in flight. A view transition paints snapshots
 * of the page, and the live document stops receiving hit tests for its length,
 * so a pointer-leave reported during one is not a real leave: hover feedback
 * should keep its state and let the next real pointer event correct it.
 */
export function isPhaseSwitching(): boolean {
  return document.documentElement.dataset.phaseSwitching !== undefined;
}

/**
 * Click switches use the glow tokens; clock-driven switches the auto tokens.
 * "instant" applies at once with no crossfade: it is for a change the visitor
 * did not watch happen (a tab regaining focus after a boundary, a pick made in
 * another tab), where a 4s fade would replay something they already missed.
 */
export type PhaseSwitchKind = "click" | "auto" | "instant";

const DEFAULT_PHASE_SWITCH_MS = 400;

/** The part of the View Transitions API this file relies on. */
type PhaseViewTransition = {
  /** Rejects with AbortError when a newer transition preempts this one. */
  ready: Promise<void>;
  /** Rejects if the update callback throws or its promise rejects. */
  updateCallbackDone: Promise<void>;
  /** Settles on both paths; see `flushPhaseSwitch`. */
  finished: Promise<void>;
  /** Removes the pseudo tree at once, so the live page is hit-testable again. */
  skipTransition: () => void;
};

type DocumentWithViewTransitions = Document & {
  /**
   * The callback runs after the old state has been captured and before the
   * browser snapshots the new one; a returned promise holds the snapshot back
   * until it settles.
   */
  startViewTransition?: (callback: () => Promise<void>) => PhaseViewTransition;
};

/** Reads a `400ms` / `0.4s` duration token; falls back to the default. */
function readPhaseSwitchMs(kind: PhaseSwitchKind): number {
  const token =
    kind === "auto"
      ? "--phase-auto-transition-duration"
      : "--horizon-transition-duration";
  const raw = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
  const match = /^([\d.]+)(ms|s)$/.exec(raw);

  if (!match) return DEFAULT_PHASE_SWITCH_MS;

  const value = Number(match[1]);

  return match[2] === "s" ? value * 1000 : value;
}

/** Writes queued for the next flush; a click can queue more than one. */
let pendingWrites: Array<() => void> = [];
let pendingKind: PhaseSwitchKind = "click";
let flushQueued = false;
let switchGeneration = 0;

/** The three values the document's theme attributes carry. */
type ThemeAttributes = {
  mode: Mode;
  dayPhase: DayPhase;
  phase: Phase;
};

/**
 * What the document will show once the queued writes land. The attributes on
 * <html> are only written inside the view transition's callback (a frame after
 * the call), so reading them to decide whether a pick "changed" lets a reverse
 * inside that frame (A -> B -> A) see A, call itself a no-op, and write A while
 * the queued B lands afterwards. Comparing against this overlay first makes the
 * latest call always the one that wins, in call order.
 */
let pendingAttributes: Partial<ThemeAttributes> | null = null;

/** Flushes whose callback has not run yet; the overlay lives until all have. */
let unappliedFlushes = 0;

/** The transition currently on screen, so input can end it; see `skipPhaseSwitch`. */
let activeTransition: PhaseViewTransition | null = null;

/** Callbacks waiting for the crossfade to end and hit testing to return. */
const switchEndCallbacks = new Set<() => void>();

/**
 * Runs `callback` once the crossfade in flight has ended and the live page can
 * be hit tested again (Chrome re-targets the pointer a frame or two after the
 * marker clears, so the callback runs after two frames). Returns a cancel
 * function. Nothing runs if no crossfade is in flight when this is called.
 */
export function whenPhaseSwitchEnds(callback: () => void): () => void {
  if (!isPhaseSwitching()) return () => {};

  switchEndCallbacks.add(callback);

  return () => {
    switchEndCallbacks.delete(callback);
  };
}

function drainSwitchEndCallbacks(): void {
  if (switchEndCallbacks.size === 0) return;

  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => {
      // A newer crossfade started: it will drain these when it ends.
      if (isPhaseSwitching()) return;

      const callbacks = [...switchEndCallbacks];

      switchEndCallbacks.clear();

      for (const callback of callbacks) callback();
    }),
  );
}

/**
 * Ends the crossfade on screen at once. While a view transition runs, Chrome
 * hit-tests the root element, not the live page, for the whole length of the
 * fade (`pointer-events: none` on the pseudo-elements does not help: the live
 * content is hidden, so the pointer lands on <html>). Removing the pseudo tree
 * is the one thing that gives the page its input back, and it is synchronous:
 * the next hit test already sees the live page. The document is already in its
 * end state (the callback ran before the fade started), so skipping only drops
 * the blend. Returns whether a transition was ended.
 */
export function skipPhaseSwitch(): boolean {
  const transition = activeTransition;

  if (!transition) return false;

  activeTransition = null;

  try {
    transition.skipTransition();
  } catch {
    // Already finished: nothing left to skip.
  }

  return true;
}

/**
 * Lets the render the theme event scheduled commit before the browser snapshots
 * the new state. The toggle's selection is React state, so without this the new
 * snapshot would still show the old selection and the pill would jump when the
 * crossfade ended.
 *
 * Deliberately not a frame: `requestAnimationFrame` does not run while a view
 * transition's update callback is pending — the browser is waiting on this
 * promise to start the rendering update — so awaiting a frame here deadlocks
 * until the renderer's starvation timeout. `useSyncExternalStore` flushes its
 * sync-lane render in a microtask, so two hops are enough.
 */
function settleUpdate(): Promise<void> {
  return Promise.resolve().then(() => undefined);
}

/**
 * A preempted transition rejects its promises with AbortError; that is the
 * expected result of clicking a second theme before the first crossfade ends.
 * Anything else is a real failure and must reach error tracking.
 */
function reportTransitionError(scope: string, error: unknown): void {
  if (error instanceof DOMException && error.name === "AbortError") return;

  console.error(`Theme view transition ${scope} failed.`, error);
}

/**
 * Applies every queued theme write as one crossfade.
 *
 * The browser snapshots the page before and after the change and blends the
 * two images on the compositor, so not one colour property is animated per
 * element: the paint cost of a theme change is two captures, not a full
 * repaint per frame. Every layer — the horizon, the cards, the text, the nav,
 * the toggle — is inside the same snapshot, so they start and finish together
 * by construction.
 *
 * Reduced motion keeps the crossfade (a colour change is not motion) but runs
 * it on the shortened token. Engines without the API, a zero-length token and
 * an "instant" switch apply at once instead.
 */
function flushPhaseSwitch(): void {
  flushQueued = false;

  const writes = pendingWrites;
  const kind = pendingKind;

  pendingWrites = [];
  unappliedFlushes += 1;

  const root = document.documentElement;
  const doc = document as DocumentWithViewTransitions;
  const duration = kind === "instant" ? 0 : readPhaseSwitchMs(kind);
  const generation = ++switchGeneration;

  const apply = () => {
    for (const write of writes) write();

    unappliedFlushes -= 1;

    if (unappliedFlushes === 0 && pendingWrites.length === 0) {
      pendingAttributes = null;
    }
  };

  const announce = () => {
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  };

  if (duration <= 0 || typeof doc.startViewTransition !== "function") {
    apply();
    announce();
    return;
  }

  let transition: PhaseViewTransition;

  try {
    // Marked before the transition starts so the handlers that run on the same
    // click — and anything the crossfade's pointer loss touches — can see it.
    root.dataset.phaseSwitching = kind;

    transition = doc.startViewTransition(() => {
      apply();
      announce();

      return settleUpdate();
    });
  } catch {
    delete root.dataset.phaseSwitching;
    apply();
    announce();
    drainSwitchEndCallbacks();
    return;
  }

  activeTransition = transition;

  const settle = () => {
    // A newer switch owns the attribute and clears it itself.
    if (generation !== switchGeneration) return;

    activeTransition = null;
    delete root.dataset.phaseSwitching;
    drainSwitchEndCallbacks();
  };

  transition.ready.then(undefined, (error) => {
    reportTransitionError("ready", error);
  });
  transition.updateCallbackDone.then(undefined, (error) => {
    reportTransitionError("updateCallbackDone", error);
  });
  transition.finished.then(settle, settle);
}

/**
 * Queues one theme write. Writes made in the same task — the Night -> Day
 * phase pick applies the pin and the mode together — share one crossfade
 * instead of starting a second transition that would snap the first.
 *
 * `next` is what the write sets; it is recorded straight away so the next call
 * compares against the choice just made, not against attributes that have not
 * been written yet.
 *
 * The flush is a microtask so the old snapshot is still captured before the
 * page paints the new colours. Engines without the API get the old synchronous
 * behaviour: write, then announce, in the calling task.
 */
function commitPhaseSwitch(
  kind: PhaseSwitchKind,
  next: Partial<ThemeAttributes>,
  write: () => void,
): void {
  const root = document.documentElement;
  const keys = Object.keys(next) as Array<keyof ThemeAttributes>;
  const changed = keys.some(
    (key) => (pendingAttributes?.[key] ?? root.dataset[key]) !== next[key],
  );

  if (!changed) {
    // Behind a queued write it must land after it, not before the snapshot.
    if (pendingWrites.length > 0 || flushQueued) {
      pendingWrites.push(write);
    } else {
      write();
    }

    return;
  }

  if (
    typeof (document as DocumentWithViewTransitions).startViewTransition !==
    "function"
  ) {
    write();
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    return;
  }

  pendingAttributes = { ...pendingAttributes, ...next };

  // An instant write never shortens a fade somebody else queued in this task.
  if (kind !== "instant" || pendingWrites.length === 0) {
    pendingKind = kind;
  }

  pendingWrites.push(write);

  if (flushQueued) return;

  flushQueued = true;
  queueMicrotask(flushPhaseSwitch);
}

/**
 * The last mode applied to the document. Storage writes can fail (private
 * mode), so the in-memory choice has to survive on its own.
 */
let activeMode: Mode | null = null;

/** Same fallback for the Day-phase pin: storage can be unavailable. */
let activeDayPhase: DayPhase | null = null;

/** The mode the document follows when no dev preview is pinned. */
export function getActiveMode(): Mode {
  return activeMode ?? readStoredMode();
}

/**
 * The mode the document shows or is about to show: a queued pick first (the
 * attributes are only written a frame after the call), then the attribute
 * itself, which the pre-paint script can have set before this module ran, then
 * storage.
 */
export function getCurrentMode(fallback: () => Mode = getActiveMode): Mode {
  const mode = pendingAttributes?.mode ?? document.documentElement.dataset.mode;

  return mode === "day" || mode === "night" || mode === "auto"
    ? mode
    : fallback();
}

/** The Day-phase pin the document follows when no dev preview is pinned. */
export function getActiveDayPhase(): DayPhase {
  return activeDayPhase ?? readStoredDayPhase();
}

/**
 * Applies a mode to the document: data-mode and data-phase drive the tokens,
 * and `.dark` stays for anything still keyed off the class. Night and Auto
 * resolve from the clock even when a Day-phase pin is stored; Day applies the
 * pin, or follows the clock when the pin is "clock". Returns the phase.
 */
export function applyMode(
  mode: Mode,
  date: Date = new Date(),
  kind: PhaseSwitchKind = "click",
  dayPhase: DayPhase = getActiveDayPhase(),
): Phase {
  const phase = phaseFor(date, mode, dayPhase);
  const root = document.documentElement;
  // Kept in memory straight away: a queued write must not leave the next
  // caller reading the mode this call is replacing.
  activeMode = mode;
  activeDayPhase = dayPhase;

  commitPhaseSwitch(kind, { mode, dayPhase, phase }, () => {
    root.dataset.mode = mode;
    root.dataset.dayPhase = dayPhase;
    root.dataset.phase = phase;
    writeThemeColor(phase);
    root.classList.toggle("dark", phase === "night");
  });

  return phase;
}

/**
 * Chooses the Day-mode phase. The pin is remembered even while Night or Auto
 * is active, so the next Day selection returns to it; the current mode keeps
 * ignoring it until then.
 */
export function applyDayPhase(
  dayPhase: DayPhase,
  date: Date = new Date(),
  kind: PhaseSwitchKind = "click",
): Phase {
  activeDayPhase = dayPhase;
  writeStoredDayPhase(dayPhase);

  return applyMode(getCurrentMode(), date, kind, dayPhase);
}

/**
 * Pins one phase on <html> for a dev preview, ignoring the clock. The mode is
 * derived from the phase so `data-mode` and `.dark` stay consistent.
 */
export function pinPhase(phase: Phase, kind: PhaseSwitchKind = "click"): void {
  const root = document.documentElement;

  // Remember the mode the pin is about to overwrite so unpin can restore it.
  activeMode ??= readStoredMode();

  commitPhaseSwitch(kind, { phase }, () => {
    root.dataset.phasePreview = "true";
    root.dataset.phase = phase;
    writeThemeColor(phase);
    root.dataset.mode = phase === "night" ? "night" : "day";
    root.classList.toggle("dark", phase === "night");
  });
}

/**
 * Drops the pin and puts the document back on the current mode, not on the
 * phase that happened to be pinned last.
 */
export function unpinPhase(): void {
  delete document.documentElement.dataset.phasePreview;

  // applyMode announces the change, including when only the preview flag moved.
  applyMode(getActiveMode());
}
