"use client";

import { useEffect, useRef, useState } from "react";
import "./p5-sketch.css";

/**
 * p5 fetches its friendly-error translations from a CDN on import and logs two
 * 404s when they are missing. Seeding the key it checks first skips the fetch.
 * Keep the version in step with the installed p5; a mismatch only brings the
 * 404s back.
 */
const P5_VERSION = "2.4.0";

function skipP5Translations() {
  try {
    const key = `${navigator.language}-${P5_VERSION}`;
    if (!localStorage.getItem(key)) localStorage.setItem(key, "{}");
  } catch {}
}

/** What a sketch receives besides the p5 instance. */
export type SketchEnv = {
  /** Current canvas size, kept in step with its container. */
  width: () => number;
  height: () => number;
  /** A CSS custom property resolved right now, so drawing follows the site phase. */
  css: (name: string) => string;
};

/**
 * A live p5 canvas beside the exact source that runs it.
 *
 * `source` is one string holding a function expression `(p, env) => { ... }`.
 * The canvas evaluates it and the code block prints it, so the two cannot
 * drift apart. p5 loads on the client only, runs in instance mode, follows its
 * container on resize, pauses offscreen and draws one still frame under
 * `prefers-reduced-motion`.
 */
export function P5Sketch({
  source,
  caption,
}: {
  source: string;
  caption?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let instance: {
      remove: () => void;
      loop: () => void;
      noLoop: () => void;
      resizeCanvas: (w: number, h: number) => void;
      redraw: () => void;
    } | null = null;
    const cleanups: Array<() => void> = [];

    skipP5Translations();
    void import("p5").then(({ default: P5 }) => {
      if (cancelled) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      let visible = true;
      const sync = () => {
        if (!instance) return;
        const run = visible && !reduced.matches;
        if (run) instance.loop();
        else instance.noLoop();
        host.dataset.playing = String(run);
      };

      const env: SketchEnv = {
        width: () => host.clientWidth,
        height: () => host.clientHeight,
        css: (name) => getComputedStyle(host).getPropertyValue(name).trim(),
      };
      const sketch = new Function(`return (${source})`)() as (
        p: unknown,
        env: SketchEnv,
      ) => void;

      const fit = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!instance || !w || !h || !host.dataset.ready) return;
        instance.resizeCanvas(w, h);
        instance.redraw();
      };
      P5.disableFriendlyErrors = true;
      instance = new P5((p) => {
        sketch(p, env);
        const setup = p.setup;
        p.setup = async () => {
          await setup?.();
          host.dataset.ready = "true";
          fit();
          sync();
        };
      }, host);

      const resize = new ResizeObserver(fit);
      resize.observe(host);
      const seen = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
      });
      seen.observe(host);
      reduced.addEventListener("change", sync);
      cleanups.push(
        () => resize.disconnect(),
        () => seen.disconnect(),
        () => reduced.removeEventListener("change", sync),
      );
    });

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
      instance?.remove();
    };
  }, [source]);

  const copy = async () => {
    await navigator.clipboard.writeText(source);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <figure className="p5-sketch">
      <div className="p5-sketch__grid">
        <div
          ref={hostRef}
          className="p5-sketch__canvas"
          role="img"
          aria-label="Live p5.js sketch"
        />
        <div className="p5-sketch__code">
          <button type="button" className="p5-sketch__copy" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </button>
          <pre>
            <code>{source}</code>
          </pre>
        </div>
      </div>
      {caption ? (
        <figcaption className="p5-sketch__caption">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
