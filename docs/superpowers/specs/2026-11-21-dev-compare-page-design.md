# Dev compare page — local vs live

## Intent

A dev-only route that puts the deployed site and the local build face to face, so a
change you are judging — specifically a hover state, which screenshots represent badly —
can be compared against what is actually live, at the same layout.

## Why now

The nav hover capsule is being tuned (phase-tinted fill). Judging a 1.1–1.4:1 hover pill
means seeing it move under the pointer at full size, next to the live one.

## Goals

- One page, two panes: **Live** and **Local**, both fully interactive (hover, focus, theme
  toggle work inside each).
- Both panes render the same viewport preset (default 1440) so breakpoints and the 1440
  frame match; each pane is scaled to fit its half of the window.
- Live URL is a default constant with an env override; the page shows which URL it loaded.
- Dev-only, noindex, and absent from a production build, like `/dev/system`.
- No new dependencies.

## Non-goals

- No automated pixel diff, screenshot capture, or CI job.
- No hover/scroll/theme sync between panes: the live origin is cross-origin, so scripting
  its document is impossible. The page says so.
- No production route, no auth, no sharing, no URL state for presets.
- No change to the shipped app chrome.

## Constraints

- Live origin `https://portfolio-peach-nu-xjkzhn6s2l.vercel.app` responds 200 and sends no
  `X-Frame-Options` or CSP `frame-ancestors`, so it can be framed (checked 2026-11-21).
- The local pane frames `/` on the same origin, which shares `localStorage` with the
  compare page — its theme follows the developer's own.
- The live pane keeps its own stored theme on its own origin; the panes can show
  different phases. The page states this rather than pretending to sync.
- Existing dev pages gate with `if (process.env.NODE_ENV === "production") notFound()` and
  set `robots: { index: false, follow: false }`.

## Approaches

- **Two iframes, scaled to fit (chosen).** Truthful live render, both sides hoverable. Cost:
  half-width panes, and each side must be hovered separately.
- **A/B toggle on the nav.** Same layout, one hover style at a time, but it compares two
  local styles — not the live deploy — and adds a control to shipped UI.
- **Screenshot diff script.** Repeatable and CI-able, but static: no real hover, and it
  needs a headless browser pass for every comparison.

## Design

### Files

- `src/app/dev/compare/page.tsx` — server component. Production gate, metadata, live URL
  resolution, renders the client view.
- `src/app/dev/compare/compare-view.tsx` — client component: toolbar, presets, panes.
- `src/app/dev/compare/scale.ts` — pure `scaleFor(paneWidth, presetWidth)` helper (tested).
- `src/app/dev/compare/live-url.ts` — `resolveLiveUrl(env)` and the fallback constant (tested).
- `src/app/dev/compare/*.test.*` — helper and view tests.

### Behaviour

- Toolbar: preset buttons `1440` / `1024` / `390`; one "Open live" link. A one-line note:
  panes are independent, hover each side, theme is per-origin.
- Pane: a bordered surface using the page's own phase tokens. Inside, the iframe is set to
  the preset width and a logical height that fills the pane, then scaled by
  `scale = min(1, paneWidth / presetWidth)` from the top-left, wrapper `overflow: hidden`.
  Pane size is measured with a `ResizeObserver`.
- Below `md` the panes stack; the preset still applies and the scale shrinks accordingly.
- Live URL: `process.env.NEXT_PUBLIC_LIVE_URL`, else the production domain constant. Local
  pane: `/`. Presets are local UI state; reload bumps an iframe `key`.
- No animated entrance in the compare chrome; it is a tool, not a page.

### Acceptance

- `/dev/compare` renders both sites side by side at 1440 by default, each hoverable.
- Switching preset re-renders both panes at that logical width without clipping.
- The route 404s in a production build and is excluded from robots.
- The tool works with the dev server only; no dependencies added.

### Left to the builder

- Exact preset list and copy.
- Whether the compare chrome needs its own reduced-motion handling (it has no motion).
