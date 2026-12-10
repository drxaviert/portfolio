"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DailyArt } from "@/lib/daily-art";
import { ArtImage, artImageSrc } from "./art-image";
import { PaintingFrame } from "./painting-frame";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";

/**
 * Full view: a native modal <dialog>.
 *
 * `showModal()` gives the top layer, the inert page behind, Esc-to-close and
 * the focus trap; the explicit Tab handler and Esc key listener make the same
 * guarantees in environments whose <dialog> implementation is incomplete, and
 * keep the close path identical in tests. Focus goes to Close on open and back
 * to the frame button on close.
 */

type ArtDialogProps = {
  art: DailyArt;
  open: boolean;
  onClose: () => void;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const EXIT_BACKSTOP_MS = 1500;

export function ArtDialog({ art, open, onClose }: ArtDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const exitRef = useRef<(() => void) | null>(null);
  const titleId = useId();
  const copyId = `${titleId}-copy`;
  const imageSrc = art.imageId ? artImageSrc(art.imageId, "full") : null;
  const [failureSrc, setFailureSrc] = useState<string | null>(null);
  const imageUnavailable = imageSrc !== null && failureSrc === imageSrc;

  /**
   * Every close path (button, Esc, backdrop) lands here: switch to the exit
   * state, and close for real once its transition ends. With no transition
   * (reduced CSS, tests) it closes at once. A second request while the exit
   * runs is ignored; the dialog is still modal, so nothing behind it can
   * reopen it mid-exit.
   */
  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      onClose();
      return;
    }

    if (exitRef.current) return;

    const finish = () => {
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
        onClose();
      }
    };

    dialog.dataset.status = "close";

    // getAnimations() flushes style, so the exit transitions exist by now.
    // Waiting on them (not a timer sized to the CSS duration) holds the
    // dialog open even when a busy main thread delays the transition start.
    const exit = dialog.getAnimations?.() ?? [];

    if (exit.length === 0) {
      finish();
      return;
    }

    let live = true;
    const done = () => {
      live = false;
      window.clearTimeout(timer);
      exitRef.current = null;
    };
    const settle = () => {
      if (!live) return;
      done();
      finish();
    };
    // Backstop for a timeline that never advances (e.g. a hidden tab).
    const timer = window.setTimeout(settle, EXIT_BACKSTOP_MS);

    void Promise.allSettled(exit.map((animation) => animation.finished)).then(
      settle,
    );
    exitRef.current = done;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const dialog = dialogRef.current;

    if (!dialog) return;

    const returnFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const bodyOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    dialog.dataset.status = "initial";

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    closeRef.current?.focus({ preventScroll: true });

    // Commit the initial state (panel and ::backdrop) before switching to
    // open, so the browser has a start value to transition from.
    void dialog.getBoundingClientRect();
    void getComputedStyle(dialog, "::backdrop").opacity;

    const frame = window.requestAnimationFrame(() => {
      if (dialog.dataset.status === "initial") dialog.dataset.status = "open";
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE),
      );

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !dialog.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      exitRef.current?.();
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = bodyOverflow;

      if (dialog.open) {
        if (typeof dialog.close === "function") {
          // The dialog is unmounting because the parent already closed it.
          // Its close event must not call onClose again; in StrictMode the
          // simulated cleanup would otherwise close the re-mounted dialog.
          closingRef.current = true;
          dialog.close();
        } else {
          dialog.removeAttribute("open");
        }
      }

      if (returnFocus?.isConnected) {
        returnFocus.focus({ preventScroll: true });
      }
    };
  }, [open, requestClose]);

  if (!open) return null;

  const handleNativeClose = () => {
    if (closingRef.current) {
      closingRef.current = false;
      return;
    }

    onClose();
  };

  // Portalled to <body>: the home frame scales with `zoom`, and a dialog inside
  // it inherits that zoom, so its 92vw/92dvh box and backdrop were sized and
  // centred in zoomed space and stopped short of the viewport.
  return createPortal(
    <dialog
      ref={dialogRef}
      className="art-dialog"
      data-lenis-prevent
      aria-labelledby={titleId}
      aria-modal="true"
      onClose={handleNativeClose}
      onCancel={(event) => {
        // Esc's native cancel would close without the exit; run it instead.
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        event.stopPropagation();

        if (event.target !== event.currentTarget) return;

        requestClose();
      }}
    >
      <div className="art-dialog-panel">
        <button
          ref={closeRef}
          type="button"
          className="art-dialog-close"
          aria-label="Close full view"
          onClick={requestClose}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path
              d="M5 5l10 10M15 5 5 15"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <div className="art-dialog-stage art-dialog-reveal">
          <PaintingFrame art={art}>
            <ArtImage
              art={art}
              variant="full"
              onUnavailable={(src) => {
                if (src === imageSrc) setFailureSrc(src);
              }}
              onAvailable={(src) => {
                if (src === imageSrc) setFailureSrc(null);
              }}
            />
          </PaintingFrame>
        </div>

        <div className="art-dialog-copy-wrap">
          <div
            id={copyId}
            className="art-dialog-copy art-dialog-reveal art-dialog-reveal--delay"
          >
            <p className="art-dialog-kicker">Today’s painting</p>
            <h2 id={titleId} className="art-dialog-title" dir="auto">
              {art.title}
            </h2>
            <p className="art-dialog-artist">{art.artist}</p>
            <p className="art-dialog-synopsis">{art.synopsis}</p>
            {art.synopsisCredit ? (
              <p className="art-dialog-credit">{art.synopsisCredit}</p>
            ) : null}

            {imageUnavailable ? (
              <p className="art-dialog-note" role="status">
                The image service did not respond, so the painting itself could
                not be loaded. The record and the Met link are still valid.
              </p>
            ) : null}

            {art.fallback ? (
              <p className="art-dialog-note">
                The Metropolitan Museum could not be reached, so this is a
                bundled stand-in. Close and try again in a little while.
              </p>
            ) : (
              <dl className="art-dialog-facts">
                <div>
                  <dt>Date</dt>
                  <dd>{art.dateDisplay}</dd>
                </div>
                {art.medium ? (
                  <div>
                    <dt>Medium</dt>
                    <dd>{art.medium}</dd>
                  </div>
                ) : null}
                {art.placeOfOrigin ? (
                  <div>
                    <dt>Origin</dt>
                    <dd>{art.placeOfOrigin}</dd>
                  </div>
                ) : null}
                {art.styleTitle ? (
                  <div>
                    <dt>Style</dt>
                    <dd>{art.styleTitle}</dd>
                  </div>
                ) : null}
              </dl>
            )}

            {art.sourceUrl ? (
              <a
                className="art-dialog-link"
                href={art.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                View at The Metropolitan Museum of Art
                <span aria-hidden="true"> ↗</span>
              </a>
            ) : null}

            <p className="art-dialog-day">
              Chosen for today
              <span className="sr-only">. One painting per UTC day.</span>
            </p>
          </div>
          <OverlayScrollbar targetId={copyId} />
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
