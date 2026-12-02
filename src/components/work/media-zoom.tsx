"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { MediaImage } from "@/components/media/media-image";
import { MediaVideo } from "@/components/media/media-video";
import type { MediaManifest } from "@/lib/media-types";
import "./media-zoom.css";

/**
 * Click an image or video in a case study to enlarge it. A video plays on in
 * the lightbox as a muted loop with no controls (`loopMuted`, the canvas
 * viewer's contract).
 *
 * The thumbnail (`children`, rendered on the server) sits inside a button. The
 * lightbox is a native modal <dialog> in a portal: the top layer, the inert
 * page behind, focus on Close and focus returned to the button. The picture
 * FLIPs between the thumbnail's rect and its fitted rect, `transform` only, on
 * the full-view dialog's timing from docs/design-system/motion.md ("Daily
 * painting card"): 450ms in-out cubic in, 300ms the same curve out, backdrop 250ms
 * in and 300ms out (CSS, keyed on `data-status`). Reduced motion swaps the
 * flight for a 150ms opacity crossfade.
 */

// 450ms in-out cubic, not the 700ms quint: the quint front-loaded ~38% of the
// travel into the first frame and then crawled, which read as a lurch.
const OPEN_MS = 450;
const CLOSE_MS = 300; // --duration-medium-5
const REDUCED_MS = 150; // the dialog's reduced-motion crossfade
const OPEN_EASE = "cubic-bezier(0.65, 0, 0.35, 1)"; // in-out cubic
const CLOSE_EASE = "cubic-bezier(0.65, 0, 0.35, 1)"; // the open curve, same path back
const EXIT_BACKSTOP_MS = 1500;
const DECODE_CAP_MS = 250; // never hold the flight longer than this for a decode

function reducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The pose that puts the lightbox picture exactly over the thumbnail. */
function flightFrom(thumb: DOMRect, frame: DOMRect) {
  const sx = thumb.width / frame.width;
  const sy = thumb.height / frame.height;
  const dx = thumb.left - frame.left;
  const dy = thumb.top - frame.top;

  return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
}

export function MediaZoom({
  media,
  alt,
  children,
}: {
  media: MediaManifest;
  alt: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const openingRef = useRef<Animation | null>(null);

  const thumbRect = useCallback(() => {
    const thumb =
      hostRef.current?.querySelector<HTMLElement>(".media") ?? hostRef.current;

    return thumb?.getBoundingClientRect() ?? null;
  }, []);

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    const frame = frameRef.current;

    if (closingRef.current) return;

    closingRef.current = true;

    const finish = () => {
      closingRef.current = false;
      setOpen(false);
    };

    if (!dialog || !frame) {
      finish();
      return;
    }

    dialog.dataset.status = "close";

    // Hand the clip's time back while the thumbnail is still hidden: seek it
    // to where the lightbox will be when the flight lands (the lightbox keeps
    // playing), start it, and reveal it only once it has seeked.
    const zoomed = frame.querySelector("video");
    const thumbVideo = hostRef.current?.querySelector("video");
    const thumbHidden = hostRef.current?.dataset.flying === "true";
    let thumbReady: Promise<unknown> = Promise.resolve();

    if (
      thumbHidden &&
      zoomed &&
      thumbVideo &&
      Number.isFinite(zoomed.currentTime)
    ) {
      let target = zoomed.currentTime + CLOSE_MS / 1000;

      if (Number.isFinite(zoomed.duration) && zoomed.duration > 0) {
        target %= zoomed.duration;
      }

      thumbReady = new Promise<void>((resolve) => {
        thumbVideo.addEventListener("seeked", () => resolve(), { once: true });
        window.setTimeout(resolve, CLOSE_MS + 100);
      });

      try {
        thumbVideo.currentTime = target;
        void thumbVideo.play().catch(() => undefined);
      } catch {
        // A seek that cannot land keeps the thumbnail's own time.
      }
    }

    const thumb = thumbRect();
    const reduced = reducedMotion();

    // A close can land during the opening flight. The frame's box is still
    // transformed then, so measure and start from the pose it is showing, and
    // cancel the flight before reading the fitted rect: getBoundingClientRect()
    // includes transforms, and the close would otherwise fly to a rect the size
    // of the halfway picture instead of the thumbnail.
    const opening = openingRef.current;
    openingRef.current = null;
    const pose = opening ? getComputedStyle(frame).transform : "none";
    const poseOpacity = opening ? getComputedStyle(frame).opacity || "1" : "1";

    opening?.cancel();
    const fitted = frame.getBoundingClientRect();

    const animation =
      typeof frame.animate !== "function"
        ? null
        : reduced || !thumb
          ? frame.animate([{ opacity: poseOpacity }, { opacity: 0 }], {
              duration: REDUCED_MS,
              easing: "linear",
              fill: "forwards",
            })
          : frame.animate(
              [{ transform: pose }, { transform: flightFrom(thumb, fitted) }],
              { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" },
            );

    if (!animation) {
      finish();
      return;
    }

    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      finish();
    };
    const timer = window.setTimeout(settle, EXIT_BACKSTOP_MS);

    void Promise.all([
      animation.finished.catch(() => undefined),
      thumbReady,
    ]).then(settle);
  }, [thumbRect]);

  useLayoutEffect(() => {
    if (!open) return;

    const dialog = dialogRef.current;
    const frame = frameRef.current;

    if (!dialog || !frame) return;

    dialog.dataset.status = "initial";

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    closeRef.current?.focus({ preventScroll: true });

    // Commit the initial backdrop state before switching to open, so the
    // browser has a start value to transition from.
    void dialog.getBoundingClientRect();

    // Hold the picture back until the full-res image is decoded: the flight
    // never starts on the blurry placeholder. The thumbnail stays visible
    // meanwhile; it is hidden only once the lightbox picture takes over.
    frame.style.visibility = "hidden";

    let cancelled = false;
    const host = hostRef.current;

    const video = frame.querySelector("video");
    const thumbVideo = host?.querySelector("video") ?? null;
    const handOff = () => thumbVideo?.pause();

    const fly = () => {
      // A close may have started during the decode wait: leave the lightbox
      // hidden and let the close finish; it must not open mid-dismiss.
      if (cancelled || closingRef.current) return;

      const thumb = thumbRect();

      // The thumbnail kept playing during the wait: re-read its time so the
      // lightbox starts in step, and let the lightbox carry on from there.
      if (video && thumbVideo) {
        if (video.readyState >= 1) {
          const drift = Math.abs(video.currentTime - thumbVideo.currentTime);

          if (drift > 0.1) {
            try {
              video.currentTime = thumbVideo.currentTime;
            } catch {
              // A seek that cannot land keeps the seeded frame.
            }
          }
        }

        // Hand off only now, at flight start, so a close during the decode
        // wait leaves the thumbnail playing instead of paused forever.
        if (video.paused) {
          video.addEventListener("playing", handOff, { once: true });
        } else {
          thumbVideo.pause();
        }
      }

      frame.style.visibility = "";
      if (host) host.dataset.flying = "true";

      // The scrim fades in on the flight's own frame. Setting it when the
      // dialog opened dims the page for the whole decode wait with nothing
      // moving, which reads as a dim-only beat before the zoom.
      if (dialog.dataset.status === "initial") dialog.dataset.status = "open";

      if (typeof frame.animate !== "function") return;

      openingRef.current =
        reducedMotion() || !thumb
          ? frame.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: REDUCED_MS,
              easing: "linear",
            })
          : frame.animate(
              [
                { transform: flightFrom(thumb, frame.getBoundingClientRect()) },
                { transform: "none" },
              ],
              { duration: OPEN_MS, easing: OPEN_EASE },
            );
    };

    const img = frame.querySelector("img");
    let ready: Promise<unknown> = Promise.resolve();

    if (img && typeof img.decode === "function") {
      ready = img.decode().catch(() => undefined);
    } else if (video && thumbVideo) {
      // The lightbox clip is a fresh element that would start at 0: seed it
      // with the thumbnail's time and hold the flight until that frame is up.
      const at = thumbVideo.currentTime;

      ready = new Promise<void>((resolve) => {
        const seek = () => {
          if (Math.abs(video.currentTime - at) < 0.05) {
            resolve();
            return;
          }
          video.addEventListener("seeked", () => resolve(), { once: true });
          try {
            video.currentTime = at;
          } catch {
            resolve();
          }
        };

        if (video.readyState >= 1) seek();
        else video.addEventListener("loadedmetadata", seek, { once: true });
      });
    }

    const decoded: Promise<unknown> = Promise.race([
      ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, DECODE_CAP_MS)),
    ]);

    void decoded.then(fly);

    return () => {
      cancelled = true;
      openingRef.current?.cancel();
      openingRef.current = null;
      video?.removeEventListener("playing", handOff);
      if (host) delete host.dataset.flying;
    };
  }, [open, thumbRect]);

  useEffect(() => {
    if (!open) return;

    const dialog = dialogRef.current;
    const returnFocus = buttonRef.current;

    // Listening on document puts this ahead of the drawer's window listener,
    // which skips an Escape that is already defaultPrevented: one Esc closes
    // the lightbox, the next one steps the drawer.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (!event.repeat) requestClose();
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);

      if (dialog?.open && typeof dialog.close === "function") dialog.close();

      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [open, requestClose]);

  return (
    <>
      <div className="wd-zoom" ref={hostRef}>
        {children}
        <button
          ref={buttonRef}
          type="button"
          className="wd-zoom-hit"
          aria-label={
            alt ? `Enlarge ${media.kind}: ${alt}` : `Enlarge ${media.kind}`
          }
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      </div>

      {open
        ? createPortal(
            <dialog
              ref={dialogRef}
              className="wd-lightbox"
              aria-label={alt || `Enlarged ${media.kind}`}
              onCancel={(event) => event.preventDefault()}
              onClick={(event) => {
                // The first click of a double-click opens the dialog under the
                // cursor, so the second one arrives here with `detail` 2 and
                // would close what just opened. A multi-click gesture is one
                // open, not an open and a dismiss.
                if (event.detail > 1) return;
                requestClose();
              }}
            >
              <div
                ref={frameRef}
                className="wd-lightbox-frame"
                style={
                  {
                    "--zoom-w": media.width,
                    "--zoom-h": media.height,
                  } as CSSProperties
                }
              >
                {media.kind === "image" ? (
                  <MediaImage
                    media={media}
                    alt={alt}
                    className="wd-lightbox-media"
                    sizes="92vw"
                    fullRes
                    priority
                  />
                ) : (
                  <MediaVideo
                    media={media}
                    alt={alt}
                    className="wd-lightbox-media"
                    loopMuted
                  />
                )}
              </div>
              <button
                ref={closeRef}
                type="button"
                className="wd-lightbox-close"
                aria-label="Close"
                onClick={(event) => {
                  event.stopPropagation();
                  requestClose();
                }}
              >
                <svg
                  viewBox="0 0 20 20"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            </dialog>,
            document.body,
          )
        : null}
    </>
  );
}
