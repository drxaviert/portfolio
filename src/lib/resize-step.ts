/**
 * The reader's one resize step.
 *
 * Reader components (breadcrumb, overlay scrollbar, show-top button, scroll
 * ruler, scroll geometry, About measurers) never listen for resize themselves.
 * Each one registers a `read` phase (touch layout, return a snapshot) and an
 * optional `write` phase (apply the snapshot). A shared ResizeObserver and one
 * window `resize` listener mark registrations dirty; everything dirty is
 * flushed in ONE animation frame: every read first, then every write. Reads
 * therefore never follow a write in the same frame, so a resize costs one
 * layout instead of one per component.
 *
 * `read` must not write to the DOM or set state; `write` must not read layout.
 * Returning `undefined` from `read` skips that registration's `write`.
 */
export type ResizeStep<T> = {
  /** Elements whose size changes should trigger this step. */
  targets?: Iterable<Element | null | undefined>;
  /** Layout reads only. Return a snapshot for `write`, or undefined to skip. */
  read(): T | undefined;
  /** DOM / state writes only, from the snapshot `read` returned. */
  write?(snapshot: T): void;
  /** Re-run when web fonts finish loading (default true). */
  fonts?: boolean;
};

export type ResizeStepHandle = {
  /** Queue this step for the next shared frame (coalesced with every other). */
  request(): void;
  /** Run read then write now, synchronously (committed events). */
  runNow(): void;
  /**
   * The first measure of a mount: batched with every other `runInitial` of the
   * same task and flushed in a microtask, so it still lands before paint but
   * every mount's reads run before any mount's writes. Mounting N measurers
   * with `runNow` costs N layouts (each one's write dirties the next one's
   * read); this costs one.
   */
  runInitial(): void;
  /** Also re-run this step when `el` resizes. */
  observe(el: Element | null | undefined): void;
  /** Unregister. Safe mid-frame: a destroyed step never reads or writes. */
  destroy(): void;
};

type Entry = {
  step: ResizeStep<unknown>;
  destroyed: boolean;
  observed: Set<Element>;
};

const entries = new Set<Entry>();
const byElement = new Map<Element, Set<Entry>>();
const dirty = new Set<Entry>();
let frame = 0;
let observer: ResizeObserver | null = null;
let windowListening = false;

function requestEntry(entry: Entry) {
  if (entry.destroyed) return;
  dirty.add(entry);
  if (!frame) frame = requestAnimationFrame(flush);
}

function requestAll() {
  entries.forEach(requestEntry);
}

/** A web font finished loading: re-measure the steps that depend on text. */
function requestForFonts() {
  entries.forEach((entry) => {
    if (entry.step.fonts !== false) requestEntry(entry);
  });
}

function rethrow(error: unknown) {
  queueMicrotask(() => {
    throw error;
  });
}

const initial = new Set<Entry>();
let initialQueued = false;

function flushInitial() {
  initialQueued = false;
  const batch = Array.from(initial);
  initial.clear();
  runBatch(batch);
}

function flush() {
  frame = 0;
  const batch = Array.from(dirty);
  dirty.clear();
  runBatch(batch);
}

function runBatch(batch: Entry[]) {
  // Read phase: every registered read, before any write.
  const snapshots: [Entry, unknown][] = [];
  for (const entry of batch) {
    if (entry.destroyed) continue;
    try {
      const snapshot = entry.step.read();
      if (snapshot !== undefined) snapshots.push([entry, snapshot]);
    } catch (error) {
      rethrow(error);
    }
  }

  // Write phase. A step destroyed by an earlier write (an unmount mid-frame)
  // is skipped.
  for (const [entry, snapshot] of snapshots) {
    if (entry.destroyed) continue;
    try {
      entry.step.write?.(snapshot);
    } catch (error) {
      rethrow(error);
    }
  }
}

function ensureListeners() {
  if (!observer && typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver((records) => {
      for (const record of records) {
        byElement.get(record.target)?.forEach(requestEntry);
      }
    });
  }
  if (!windowListening) {
    window.addEventListener("resize", requestAll);
    // `loadingdone`, not `document.fonts.ready`: reading `ready` forces a
    // synchronous style update (about 58ms at 4x CPU inside the open commit).
    document.fonts?.addEventListener("loadingdone", requestForFonts);
    windowListening = true;
  }
}

function releaseListeners() {
  if (entries.size > 0) return;
  if (windowListening) {
    window.removeEventListener("resize", requestAll);
    document.fonts?.removeEventListener("loadingdone", requestForFonts);
    windowListening = false;
  }
  observer?.disconnect();
  observer = null;
  if (frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

export function registerResizeStep<T>(step: ResizeStep<T>): ResizeStepHandle {
  const entry: Entry = {
    step: step as ResizeStep<unknown>,
    destroyed: false,
    observed: new Set(),
  };

  entries.add(entry);
  ensureListeners();

  function observe(el: Element | null | undefined) {
    if (!el || entry.destroyed || !observer || entry.observed.has(el)) return;
    entry.observed.add(el);
    let set = byElement.get(el);
    if (!set) {
      set = new Set();
      byElement.set(el, set);
      observer.observe(el);
    }
    set.add(entry);
  }

  for (const el of step.targets ?? []) observe(el);

  return {
    request: () => requestEntry(entry),
    runNow() {
      if (entry.destroyed) return;
      const snapshot = step.read();
      if (snapshot !== undefined) step.write?.(snapshot);
    },
    runInitial() {
      if (entry.destroyed) return;
      initial.add(entry);
      if (!initialQueued) {
        initialQueued = true;
        queueMicrotask(flushInitial);
      }
    },
    observe,
    destroy() {
      if (entry.destroyed) return;
      entry.destroyed = true;
      dirty.delete(entry);
      initial.delete(entry);
      entries.delete(entry);
      entry.observed.forEach((el) => {
        const set = byElement.get(el);
        set?.delete(entry);
        if (set && set.size === 0) {
          byElement.delete(el);
          observer?.unobserve(el);
        }
      });
      entry.observed.clear();
      releaseListeners();
    },
  };
}
