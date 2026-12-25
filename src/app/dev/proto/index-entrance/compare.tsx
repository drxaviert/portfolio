"use client";

import { useEffect, useRef, useState } from "react";
import type { IndexEntrance } from "@/components/dev/index-entrance";
import type { TimeWarpApi } from "@/components/dev/motion-debug/time-warp";
import "./compare.css";

const VARIANTS: { id: IndexEntrance; name: string; line: string }[] = [
  {
    id: "a",
    name: "A · Tighter cascade",
    line: "Rows still follow each other, but start sooner and closer together.",
  },
  {
    id: "b",
    name: "B · With the panel",
    line: "Everything enters at once, on the frame the panel starts to rise.",
  },
  {
    id: "current",
    name: "Current",
    line: "As on the live site: a 300ms wait, then one row every 80ms.",
  },
];
const SPEEDS = [1, 0.5, 0.25];
const PAGES = ["Work", "Play"] as const;
type PageName = (typeof PAGES)[number];

type FrameWindow = Window & {
  __timeWarp?: TimeWarpApi;
  HTMLElement: typeof HTMLElement;
};

/** As good as stopped; the time warp maps no start times at a true 0. */
const HELD = 0.001;

const navLink = (frame: HTMLIFrameElement, page: PageName) =>
  frame.contentDocument?.querySelector<HTMLAnchorElement>(
    `[data-nav-dock] a[aria-label="${page}"]`,
  ) ?? null;

/** At home, hydrated (the link is React's), and done with the home entrance. */
function isReady(frame: HTMLIFrameElement, page: PageName): boolean {
  const link = navLink(frame, page);
  return (
    link !== null &&
    Object.keys(link).some((key) => key.startsWith("__reactProps")) &&
    frame.contentDocument?.documentElement.dataset.entrancePlayed === "true"
  );
}

/**
 * Clicks the link in every frame and lets their opens run from one moment. The
 * frames share a thread, so they mount the page one after the other: each is
 * held on the first frame of its open (nothing has moved yet) until all are
 * there, then the clocks start together.
 */
function openTogether(
  frames: HTMLIFrameElement[],
  page: PageName,
  speed: number,
) {
  const clocks = frames.map(
    (frame) => (frame.contentWindow as FrameWindow).__timeWarp,
  );
  let waiting = frames.length;
  const start = () => {
    window.clearTimeout(late);
    for (const clock of clocks) clock?.setScale(speed);
  };
  // A frame that never opens must not hold the others for good.
  const late = window.setTimeout(start, 5000);

  frames.forEach((frame, index) => {
    const root = frame.contentDocument?.documentElement;
    if (!root) return;
    const observer = new MutationObserver(() => {
      if (!root.querySelector('.wd-expand-layer[data-phase="opening"]')) return;
      observer.disconnect();
      clocks[index]?.setScale(HELD);
      if (--waiting > 0) return;
      // The last one's first frame is its slowest: start after it is drawn.
      requestAnimationFrame(() => requestAnimationFrame(start));
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributeFilter: ["data-phase"],
    });
    navLink(frame, page)?.click();
  });
}

export function IndexEntranceCompare() {
  const [page, setPage] = useState<PageName>("Work");
  const [speed, setSpeed] = useState(1);
  const [withCurrent, setWithCurrent] = useState(false);
  /** A new run mounts new frames, so every replay starts from a fresh home. */
  const [run, setRun] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const usedRef = useRef(false);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.4);

  const shown = withCurrent ? VARIANTS : VARIANTS.slice(0, 2);

  useEffect(() => {
    const box = rowRef.current?.querySelector(".ie-box");
    if (!box) return;
    const observer = new ResizeObserver(() => setScale(box.clientWidth / 1440));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // With a third frame they all start over, from home.
  const framesKey = `${run}-${withCurrent}`;
  useEffect(() => {
    usedRef.current = false;
  }, [framesKey]);

  useEffect(() => {
    if (!preparing) return;

    const timer = window.setInterval(() => {
      const frames = [...(rowRef.current?.querySelectorAll("iframe") ?? [])];
      for (const frame of frames) {
        // Home comes in at full speed, whatever the overlay last used.
        (frame.contentWindow as FrameWindow).__timeWarp?.setScale(1);
      }
      if (!frames.every((frame) => isReady(frame, page))) return;
      window.clearInterval(timer);

      for (const frame of frames) {
        // The drawer focuses itself as it opens; keep focus on the controls.
        (frame.contentWindow as FrameWindow).HTMLElement.prototype.focus =
          () => {};
      }
      openTogether(frames, page, speed);
      usedRef.current = true;
      setPreparing(false);
    }, 100);

    return () => window.clearInterval(timer);
  }, [preparing, page, speed, framesKey]);

  const replay = () => {
    if (preparing) return;
    if (usedRef.current) setRun((n) => n + 1);
    setPreparing(true);
  };

  return (
    <main className="ie-page">
      <div className="ie-bar">
        <h1>Index entrance</h1>
        <fieldset className="ie-set" disabled={preparing}>
          <legend className="sr-only">Page</legend>
          {PAGES.map((name) => (
            <label key={name}>
              <input
                type="radio"
                name="page"
                checked={page === name}
                onChange={() => setPage(name)}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <fieldset className="ie-set" disabled={preparing}>
          <legend className="sr-only">Speed</legend>
          {SPEEDS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="speed"
                checked={speed === value}
                onChange={() => setSpeed(value)}
              />
              {value}x
            </label>
          ))}
        </fieldset>
        <fieldset className="ie-set" disabled={preparing}>
          <legend className="sr-only">Frames</legend>
          <label>
            <input
              type="checkbox"
              checked={withCurrent}
              onChange={(event) => setWithCurrent(event.target.checked)}
            />
            Show current
          </label>
        </fieldset>
        <button
          type="button"
          className="ie-replay"
          aria-disabled={preparing}
          onClick={replay}
        >
          {preparing ? "Preparing…" : "Replay"}
        </button>
      </div>

      <div className="ie-row" ref={rowRef}>
        {shown.map((variant) => (
          <section className="ie-cell" key={variant.id}>
            <h2>{variant.name}</h2>
            <p>
              {variant.line}{" "}
              <a
                href={`/?index-entrance=${variant.id}`}
                target="_blank"
                rel="noopener"
              >
                Open full size
              </a>
            </p>
            <div className="ie-box">
              {/* Inert: a picture to watch. Back or a close inside one frame
                  would step the other one's history. */}
              <iframe
                key={framesKey}
                name={`index-entrance=${variant.id}:frame`}
                src={`/?index-entrance=${variant.id}`}
                title={variant.name}
                inert
                style={{ transform: `scale(${scale})` }}
              />
            </div>
          </section>
        ))}
      </div>

      <p className="ie-note">
        Judge the order and the timing here, and smoothness in the full-size
        links: this page animates several full sites at once.
      </p>
    </main>
  );
}
