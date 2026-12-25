# Motion debugging

Dev-only overlay that slows all motion so a frame can be inspected. It is absent from production builds.

- **Open:** add `?speed` to any dev URL (`/?speed`), or press Alt+Shift+S. It stays on (localStorage `motion-debug:on`) until you turn it off with the same hotkey or the panel's button. `/dev/proto/carousel-speed` just turns it on.
- **Panel:** bottom-left (above the Next dev badge; click the header to collapse). Slider 0.05× to 2× (log), presets 0.1× to 2×, pause, reset to 1×, "scale video". Keys: `[` slower, `]` faster, `\` reset, `p` pause. The scale is remembered.
- **Scales (one virtual clock):** `performance.now`, `Date.now`, rAF timestamps, `setTimeout` and `setInterval` (so the video hold, HELD_MS, SETTLE_MS and every progress-vs-duration check keep pace), plus `playbackRate` on every Web Animation (WAAPI slots, CSS transitions, mask) and on `<video>` (clamped to 0.0625 to 16).
- **Does not scale:** `requestIdleCallback`, `event.timeStamp`, real key-repeat and pointer timing, media decoded by the browser below 0.0625×, and anything that captured the native timers before the head script ran.
- **Measure:** at 0.1× a 900 ms step takes about 9 s. Log per frame with `document.timeline.currentTime` (real) and `getComputedStyle(el).getPropertyValue("--car-x")`; headless Chrome gives real frame rates where Orca's browser does not.
- **How it works:** `src/components/dev/motion-debug/time-warp.ts` is serialized into a `<head>` script by the root layout in development only, so the clock exists before hydration; `loader.tsx` and `panel.tsx` load behind the same `NODE_ENV` check. At 1× the clock runs 1:1, and with the overlay off nothing is installed.
- **Production check:** `NEXT_DIST_DIR=.next-prod-check pnpm exec next build`, then grep the output for `__timeWarp` and `data-speed-panel`. Keep that folder name: its type paths are committed in `tsconfig.json`, so the build leaves the file alone (another name makes Next rewrite it).
- **Isolate (bisect switches):** panel checkboxes, live and remembered: hide focus ring (`.ring-surface/.ring-frame/.ring-glow` and outline), defer key focus to settle (dev-only flag read by `home-carousel.tsx`), hide edge mask, hide ghost cards. Pause with `p` at the glitch and toggle them one at a time.
