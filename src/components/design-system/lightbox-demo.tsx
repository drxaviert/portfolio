"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { useLightboxSwitch } from "@/components/lightbox/use-lightbox-switch";
import { PositionDots } from "@/components/ui/position-dots";
import { readMs } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import "@/components/lightbox/area.css";
import "./lightbox-demo.css";

/**
 * The shared lightbox switch, live, and the smallest lightbox that uses it: what
 * a new one starts from (docs/design-system/lightbox-switch.md). The pictures are
 * drawn, not loaded. Each has a circle in it, so a stretch would show at once.
 */
const ITEMS = [
  { name: "Portrait", width: 900, height: 1200, tone: "primary" },
  { name: "Square", width: 1000, height: 1000, tone: "secondary" },
  { name: "Wide", width: 1600, height: 900, tone: "primary" },
  { name: "Very wide", width: 2390, height: 1000, tone: "secondary" },
  { name: "Tall", width: 800, height: 1700, tone: "primary" },
  { name: "Tall, the same size", width: 800, height: 1700, tone: "secondary" },
] as const;
type Item = (typeof ITEMS)[number];

/** How much slower the slow-motion switch runs. */
const SLOW = 6;

function Picture({ item: { name, width, height, tone } }: { item: Item }) {
  const unit = Math.min(width, height);
  const id = `ds-lightbox-${name.replace(/\W+/g, "-").toLowerCase()}`;

  return (
    <svg
      className="ds-lightbox-picture"
      data-tone={tone}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <rect width={width} height={height} />
      <g className="ds-lightbox-lines" strokeWidth={unit / 250}>
        {Array.from({ length: Math.floor(width / 100) }, (_, i) => (
          <path key={`${id}-x${i}`} d={`M${(i + 1) * 100} 0V${height}`} />
        ))}
        {Array.from({ length: Math.floor(height / 100) }, (_, i) => (
          <path key={`${id}-y${i}`} d={`M0 ${(i + 1) * 100}H${width}`} />
        ))}
      </g>
      <circle
        cx={width / 2}
        cy={height / 2}
        r={unit * 0.36}
        strokeWidth={unit / 50}
      />
      <text x={width / 2} y={height / 2} fontSize={unit / 13}>
        {name}
      </text>
    </svg>
  );
}

export function LightboxDemo() {
  const [open, setOpen] = useState(false);
  const [slow, setSlow] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const closingRef = useRef(false);

  const { strip, pages, pageProps, reset, turn } = useLightboxSwitch({
    open,
    rootRef: dialogRef,
    trackRef,
    closingRef,
    pictureAt: (index) => ITEMS[index],
  });
  const { index } = strip.current;

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const dialog = dialogRef.current;
    const done = () => setOpen(false);
    if (typeof dialog?.animate !== "function") {
      done();
      return;
    }
    void dialog
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: readMs("--duration-short-4") ?? 160,
        fill: "forwards",
      })
      .finished.then(done, done);
  }, []);

  const step = useCallback(
    (by: -1 | 1) => {
      if (!closingRef.current) turn(by);
    },
    [turn],
  );

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.focus({ preventScroll: true });

    // The switch reads its timing off the dialog, so this is all it takes.
    if (slow && !prefersReducedMotion()) {
      for (const [name, token] of [
        ["--lightbox-step", "--duration-medium-5"],
        ["--lightbox-step-fade", "--duration-short-6"],
      ]) {
        const ms = readMs(token);
        if (ms) dialog.style.setProperty(name, `${ms * SLOW}ms`);
      }
    }
    return () => {
      if (dialog.open) dialog.close?.();
      openerRef.current?.focus({ preventScroll: true });
    };
  }, [open, slow]);

  // On the document, ahead of the drawer's own Escape on the window.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key] as
        -1 | 1 | undefined;
      if (event.key !== "Escape" && !by) return;
      event.preventDefault();
      if (event.repeat) return;
      if (by) step(by);
      else close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, open, step]);

  return (
    <div className="space-y-4 rounded-lg bg-surface-container-low p-4 shadow-card">
      <div className="ds-lightbox-thumbs">
        {ITEMS.map((item, at) => (
          <button
            key={item.name}
            type="button"
            className="ds-focus ds-demo-press ds-lightbox-thumb"
            style={{ aspectRatio: `${item.width} / ${item.height}` }}
            aria-label={`Open the picture "${item.name}"`}
            aria-haspopup="dialog"
            onClick={(event) => {
              openerRef.current = event.currentTarget;
              closingRef.current = false;
              reset(at, ITEMS.length, { loop: true });
              setOpen(true);
            }}
          >
            <Picture item={item} />
          </button>
        ))}
      </div>
      <label className="flex min-h-11 w-fit items-center gap-2 text-sm text-on-surface">
        <input
          type="checkbox"
          className="ds-focus accent-primary"
          checked={slow}
          onChange={(event) => setSlow(event.target.checked)}
        />
        Slow motion, {SLOW} times slower
      </label>

      {open
        ? createPortal(
            <dialog
              ref={dialogRef}
              className="ds-lightbox"
              data-lightbox-switch=""
              aria-label="Lightbox switch example"
              tabIndex={-1}
              onCancel={(event) => event.preventDefault()}
              onClick={close}
            >
              <div ref={trackRef} className="ds-lightbox-track">
                {pages.map((page) => {
                  const item = ITEMS[page.index];
                  return (
                    <div
                      key={page.id}
                      className="ds-lightbox-page"
                      {...pageProps(page)}
                    >
                      <div className="lightbox-area">
                        <div
                          className="ds-lightbox-frame lightbox-fit"
                          data-switch-frame=""
                          style={
                            {
                              "--picture-w": item.width,
                              "--picture-h": item.height,
                            } as CSSProperties
                          }
                        >
                          <Picture item={item} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <PositionDots
                className="ds-lightbox-dots"
                count={ITEMS.length}
                index={index}
                onStep={step}
              />
              <p className="sr-only" aria-live="polite">
                {`${index + 1} of ${ITEMS.length}: ${ITEMS[index].name}`}
              </p>
              <button
                type="button"
                className="ds-focus ds-lightbox-close"
                onClick={(event) => {
                  event.stopPropagation();
                  close();
                }}
              >
                Close
              </button>
            </dialog>,
            document.body,
          )
        : null}
    </div>
  );
}
