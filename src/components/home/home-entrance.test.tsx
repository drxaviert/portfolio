import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BEAT_MS,
  CARD_DURATION_BEATS,
  DURATION_BEATS,
  DURATION_MS,
  CARD_DELAY_MS,
  FRAME_LEAD_MS,
  STAGGER_BEATS,
  HomeEntrancePlayed,
  runEntranceGate,
  SHIPPED_ENTRANCE_TOTAL_MS,
  syncEntranceClock,
} from "./home-entrance";

const css = readFileSync(
  path.join(process.cwd(), "src/components/home/home-entrance.css"),
  "utf8",
);

describe("shipped home entrance", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    delete document.documentElement.dataset.entrancePlayed;
    delete document.documentElement.dataset.homeShown;
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.useRealTimers();
    delete document.documentElement.dataset.entrancePlayed;
    delete document.documentElement.dataset.homeShown;
    document.body.innerHTML = "";
  });

  /** The server markup a first load hydrates (the page's own <main>). */
  function placeServerMarkup() {
    const main = document.createElement("main");
    main.dataset.entrance = "soft";
    main.dataset.entranceShipped = "";
    document.body.append(main);
  }

  it("settles at 1650ms: 4 beats + 6 steps of STAGGER_BEATS (0) + a 7 beat card (150ms beat, pf-5lp.66)", () => {
    expect(BEAT_MS).toBe(150);
    expect(STAGGER_BEATS).toBe(0);
    expect(SHIPPED_ENTRANCE_TOTAL_MS).toBe(1650);
  });

  it("declares no variable that nothing reads (pf-3x9.168)", () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const declared = [...rules.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]);
    const unread = new Set(
      declared.filter((name) => !new RegExp(`var\\(${name}[,)]`).test(rules)),
    );
    // The horizon shader reads this one (readSoftRadius).
    expect([...unread]).toEqual(["--soft-softness"]);
  });

  it("keeps the TS beat in step with the css token (pf-5lp.62)", () => {
    expect(Number(css.match(/--entrance-beat: (\d+)ms/)?.[1])).toBe(BEAT_MS);
    // Every shipped start and duration is a multiple of the beat.
    expect(css).toMatch(
      /--entrance-duration: calc\(var\(--entrance-beat\) \* 6\)/,
    );
    expect(DURATION_MS).toBe(DURATION_BEATS * BEAT_MS);
    // Horizon, veil, lines and cards all read the one token.
    expect(css).toMatch(/--soft-duration: var\(--entrance-duration\)/);
    expect(CARD_DURATION_BEATS).toBe(DURATION_BEATS + 1);
    expect(css).toMatch(
      /--soft-card-duration: calc\(var\(--entrance-duration\) \+ var\(--entrance-beat\)\)/,
    );
    expect(css).toMatch(
      /--soft-card-delay: calc\(var\(--entrance-beat\) \* 4\)/,
    );
    expect(css).toContain(
      `--soft-stagger: calc(var(--entrance-beat) * ${STAGGER_BEATS})`,
    );
    expect(FRAME_LEAD_MS).toBe(2 * BEAT_MS);
    expect(CARD_DELAY_MS).toBe(4 * BEAT_MS);
    // The lines run the cards fade and blur (no rise) two beats in.
    const rule = css.match(
      /\[data-frame-line\] \{\s*animation: entrance-soft-focus[^}]*\}/,
    )?.[0];
    expect(rule).toContain("var(--entrance-duration)");
    expect(rule).toContain("var(--entrance-ease)");
    expect(rule).toContain("calc(var(--entrance-beat) * 2)");
    expect(rule).not.toMatch(/\d+ms/);
    // The horizon and the veil start at 0: no delay on their animations.
    const delayed = css.match(/animation:[^;]*var\(--entrance-beat\)[^;]*;/g);

    expect(delayed).toHaveLength(1);
  });

  it("marks the document once the sequence has settled", () => {
    placeServerMarkup();
    render(<HomeEntrancePlayed />);

    // Nothing is gated at first: the CSS animation is already running.
    expect(document.documentElement.dataset.entrancePlayed).toBeUndefined();

    vi.advanceTimersByTime(SHIPPED_ENTRANCE_TOTAL_MS - 1);
    expect(document.documentElement.dataset.entrancePlayed).toBeUndefined();

    vi.advanceTimersByTime(1);
    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
  });

  it("joins an element added mid-run to the entrance clock", async () => {
    placeServerMarkup();
    document.documentElement.dataset.entranceStart = "0";
    const late = {
      animationName: "entrance-hold",
      playState: "running",
      startTime: null as number | null,
      currentTime: 0,
      finished: Promise.resolve(),
    };
    Object.defineProperty(document, "getAnimations", {
      configurable: true,
      value: () => [late],
    });
    vi.spyOn(performance, "now").mockReturnValue(500);

    try {
      render(<HomeEntrancePlayed />);
      late.startTime = null;

      document.body.append(document.createElement("div"));
      await Promise.resolve();

      expect(late.startTime).toBe(0);
    } finally {
      vi.restoreAllMocks();
      delete (document as { getAnimations?: unknown }).getAnimations;
      delete document.documentElement.dataset.entranceStart;
    }
  });

  it("renders resting when home arrives by client navigation", () => {
    // A client-side arrival has no home markup in the document on the first
    // render: the page is created in the commit after it.
    render(<HomeEntrancePlayed />);

    // Gated before the first paint: the CSS animations never run.
    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
    expect(document.documentElement.dataset.homeShown).toBe("");
  });

  it("still plays when home had already been shown in this document", () => {
    // Leaving `/` mid-sequence and coming back costs a replay.
    document.documentElement.dataset.homeShown = "";

    render(<HomeEntrancePlayed />);

    expect(document.documentElement.dataset.entrancePlayed).toBeUndefined();

    vi.advanceTimersByTime(SHIPPED_ENTRANCE_TOTAL_MS);
    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
  });

  it("waits for a restarted entrance instead of cutting it on the clock", async () => {
    placeServerMarkup();

    // A hydration recovery replaces <main> and starts the entrance again after
    // the first mount. The clock reaches the total while that run is still going;
    // the gate must wait for it instead of cancelling its delayed cards.
    let running = true;
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const animation = {
      animationName: "entrance-soft-focus",
      playState: "running",
      finished,
    } as unknown as Animation;
    const doc = document as Document & { getAnimations?: () => Animation[] };
    doc.getAnimations = vi.fn(() => (running ? [animation] : []));

    try {
      render(<HomeEntrancePlayed />);

      vi.advanceTimersByTime(SHIPPED_ENTRANCE_TOTAL_MS);
      await vi.advanceTimersByTimeAsync(0);
      expect(document.documentElement.dataset.entrancePlayed).toBeUndefined();

      running = false;
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(document.documentElement.dataset.entrancePlayed).toBe("true");
    } finally {
      delete (doc as { getAnimations?: () => Animation[] }).getAnimations;
    }
  });

  it("keeps one gate at a time: a new run drops the last one's clock", async () => {
    const root = document.documentElement;
    runEntranceGate(root);
    vi.advanceTimersByTime(SHIPPED_ENTRANCE_TOTAL_MS - 100);

    runEntranceGate(root);
    await vi.advanceTimersByTimeAsync(SHIPPED_ENTRANCE_TOTAL_MS - 1);
    expect(root.dataset.entrancePlayed).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1);
    expect(root.dataset.entrancePlayed).toBe("true");

    // Nor does its 10s ceiling reach into a run that starts after it ended.
    delete root.dataset.entrancePlayed;
    vi.advanceTimersByTime(20_000);
    expect(root.dataset.entrancePlayed).toBeUndefined();
  });

  it("does not mark when it is torn down before the sequence settles", () => {
    placeServerMarkup();
    const view = render(<HomeEntrancePlayed />);

    view.unmount();

    expect(document.documentElement.dataset.entrancePlayed).toBeUndefined();

    // A remount (React's dev double-invoke, or a return) starts a fresh timer
    // and still waits for the settle.
    placeServerMarkup();
    render(<HomeEntrancePlayed />);
    vi.advanceTimersByTime(SHIPPED_ENTRANCE_TOTAL_MS);
    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
  });

  it("stays resting when the document was marked before arrival", () => {
    // The reader marks the document before it pushes '/', so home must paint
    // resting even though its server markup is already here.
    placeServerMarkup();
    document.documentElement.dataset.entrancePlayed = "true";

    render(<HomeEntrancePlayed />);

    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
    vi.advanceTimersByTime(SHIPPED_ENTRANCE_TOTAL_MS);
    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
  });

  it("holds the featured card's media frame at 0 for the card's delay (pf-3x9.77)", () => {
    // The card's LCP fade starts at 0.01, which would paint the preview's
    // placeholder ahead of the card. The frame waits out the same delay.
    const hold = css.match(
      /@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-entrance-played\]\)\s*\[data-entrance="soft"\]\s*\[data-entrance-item="3"\][\s\S]*?\r?\n\}\r?\n/,
    )?.[0];

    expect(hold).toBeTruthy();
    expect(hold).toContain(".fc-frame");
    expect(hold).toContain("entrance-soft-hold");
    expect(hold).toContain("var(--soft-card-delay)");
    expect(hold).toContain("var(--entrance-h) * var(--soft-stagger)");
  });

  it("hints will-change for the blur only while the entrance is unplayed", () => {
    // The hint is worth it only for the layerise at the start of the blur.
    const hint = css.match(
      /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\r?\n\}\r?\n/,
    )?.[0];

    expect(hint).toBeTruthy();
    // Both animating surfaces (cards and the nav) are covered.
    expect(hint).toContain(".entrance-body");
    expect(hint).toContain(".wd-nav-dock");
    // The lines carry no blur, so they get no layer hint (pf-5lp.62).
    expect(hint).not.toContain("[data-frame-line]");
    // And every selector in it is dropped by the same gate that ends the
    // animations, so no layer outlives the sequence.
    expect(
      (hint!.match(/:root:not\(\[data-entrance-played\]\)/g) ?? []).length,
    ).toBe(2);
    // No unconditional will-change anywhere in the entrance stylesheet: the
    // other one is the primer's, which is laid out only before the run.
    expect(css.match(/will-change: [^;]+;/g)).toEqual([
      "will-change: filter;",
      "will-change: filter;",
    ]);
    expect(css).toMatch(/\.entrance-prime > \[style\] \{[^}]*will-change/);
  });

  it("draws everything before the run, unseen (pf-5lp.67)", () => {
    // At 0 an element is not drawn, so its GPU programs would be compiled on the
    // frame it starts to fade, and hold it.
    const starts = [...css.matchAll(/from \{\s*opacity: ([\d.]+);/g)].map(
      (match) => Number(match[1]),
    );
    expect(starts).toEqual([0.01, 0.001, 1, 0.001, 0.001]);
    // Held as one, whatever is in there.
    expect(css).toMatch(
      /:root\[data-entrance-wait\][^{]*\n {2}\* \{\s*animation-play-state: paused !important;/,
    );
    // The primer is laid out only for its one frame.
    expect(css).toMatch(/\.entrance-prime \{\s*display: none;/);
    expect(css).toMatch(
      /:root\[data-entrance-wait="prime"\] \.entrance-prime \{/,
    );
  });

  it("ships a CSS-only start and a reduced-motion fade", () => {
    // The animation, not JS, carries the start pose: SSR markup + backwards fill.
    expect(css).toContain('[data-entrance="soft"] .entrance-body');
    expect(css).toContain("entrance-soft-focus");
    expect(css).toContain("backwards");
    // The veil must not depend on backdrop-filter.
    expect(css).not.toMatch(/\.entrance-soft\s*{[^}]*backdrop-filter/);
    // Reduced motion: one 120ms fade (--entrance-reduced-duration, which points
    // at --duration-short-2), no filter, no softness animation.
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*entrance-fade-in var\(--entrance-reduced-duration\)/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*filter: none !important/,
    );
    // One play per document.
    expect(css).toContain(":root[data-entrance-played]");
  });

  it("cards, nav and lines share one opacity + blur keyframe with no rise (pf-5lp.62)", () => {
    const frames =
      css.match(/@keyframes entrance-soft-focus \{([\s\S]*?)\n\}/)?.[1] ?? "";

    expect(frames).toContain("filter: blur(var(--soft-blur");
    expect(frames).not.toContain("translate");
    expect(css).not.toContain("entrance-soft-line");
    expect(css).not.toContain("entrance-soft-card-split");
  });

  it("fades the featured card from 0.01, never 0, so its title counts for LCP", () => {
    // The featured card holds the largest text on a phone, so its title is the
    // LCP element. Chrome ignores a fully transparent element, so the original
    // rise, fade and blur start at 1% opacity: unseen, but painted on frame one.
    expect(css).toMatch(
      /\[data-entrance="soft"\] \[data-entrance-item="3"\] \.entrance-body \{\s*animation-name: entrance-soft-card-lcp;/,
    );

    const frames =
      css.match(/@keyframes entrance-soft-card-lcp \{([\s\S]*?)\n\}/)?.[1] ??
      "";
    expect(frames).toMatch(/opacity: 0\.01/);
    expect(frames).not.toMatch(/opacity: 0;/);
    expect(frames).toContain("filter: blur(var(--soft-blur");
    expect(frames).not.toContain("translate");
  });
});

describe("entrance clock (syncEntranceClock)", () => {
  function fakeAnimation(startTime: number | null, currentTime = 0) {
    return { startTime, currentTime } as unknown as Animation;
  }

  beforeEach(() => {
    delete document.documentElement.dataset.entranceStart;
  });

  afterEach(() => {
    delete document.documentElement.dataset.entranceStart;
  });

  it("stamps the clock once from the first copy when the server did not", () => {
    const root = document.documentElement;

    syncEntranceClock(root, [fakeAnimation(100, 300)], 1000);
    expect(root.dataset.entranceStart).toBe("700");

    // A later copy never moves the clock.
    syncEntranceClock(root, [fakeAnimation(null, 0)], 1500);
    expect(root.dataset.entranceStart).toBe("700");
  });

  it("does not stamp a run that is still waiting for its first frame", () => {
    const root = document.documentElement;

    expect(syncEntranceClock(root, [fakeAnimation(null)], 400)).toBe(false);
    expect(root.dataset.entranceStart).toBeUndefined();
  });

  it("joins a copy that mounts mid-run at the run's own start time", () => {
    const root = document.documentElement;
    root.dataset.entranceStart = "200";
    const fresh = fakeAnimation(null);
    const lagging = fakeAnimation(650);

    syncEntranceClock(root, [fresh, lagging], 700);

    expect(fresh.startTime).toBe(200);
    expect(lagging.startTime).toBe(200);
  });

  it("leaves a copy that is already in step alone", () => {
    const root = document.documentElement;
    root.dataset.entranceStart = "200";
    const inStep = fakeAnimation(215);

    syncEntranceClock(root, [inStep], 700);

    expect(inStep.startTime).toBe(215);
  });

  it("does not fast-forward a copy that mounts after the sequence", () => {
    const root = document.documentElement;
    root.dataset.entranceStart = "200";
    const late = fakeAnimation(null);

    const over = syncEntranceClock(
      root,
      [late],
      200 + SHIPPED_ENTRANCE_TOTAL_MS,
    );

    // Nothing to join: the caller renders this copy resting.
    expect(over).toBe(true);
    expect(late.startTime).toBeNull();
  });

  it("renders a late server-rendered copy resting, so a slow device never replays", () => {
    vi.useFakeTimers();
    document.documentElement.dataset.entranceStart = "0";
    vi.spyOn(performance, "now").mockReturnValue(
      SHIPPED_ENTRANCE_TOTAL_MS + 4000,
    );
    const main = document.createElement("main");
    main.dataset.entranceShipped = "";
    document.body.append(main);

    render(<HomeEntrancePlayed />);

    expect(document.documentElement.dataset.entrancePlayed).toBe("true");

    vi.restoreAllMocks();
    vi.useRealTimers();
    delete document.documentElement.dataset.entrancePlayed;
    delete document.documentElement.dataset.homeShown;
    document.body.innerHTML = "";
  });
});
