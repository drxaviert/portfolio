# Dev Compare Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a dev-only `/dev/compare` route that renders the live deploy and the local build side by side, each fully interactive, at a shared viewport preset.

**Architecture:** A server page gates production and resolves the live URL; one client view owns the preset, the two panes, and a per-pane fit hook that measures the wrapper and scales an iframe of the site to fill it. Pure `scaleFor` and `resolveLiveUrl` helpers keep the math and the URL rules testable outside jsdom layout.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4 tokens, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-21-dev-compare-page-design.md`

## Global Constraints

- Dev-only: `if (process.env.NODE_ENV === "production") notFound()` and `robots: { index: false, follow: false }`, matching `src/app/dev/system/page.tsx`.
- No new dependencies.
- Chrome colours only through Tailwind token classes (`bg-surface`, `text-on-surface`, `border-outline-variant`, …); no raw hex.
- No entrance animation in the compare chrome.
- Live URL default: `https://portfolio-peach-nu-xjkzhn6s2l.vercel.app`, overridable by `NEXT_PUBLIC_LIVE_URL`.
- Verify with `pnpm exec vitest run <path>`, `pnpm exec prettier --check <paths>`, `pnpm typecheck`, `pnpm lint`.
- Work happens in the current working tree (an active dev server is serving it); no worktree.

---

### Task 1: Scale helper

**Files:**
- Create: `src/app/dev/compare/scale.ts`
- Test: `src/app/dev/compare/scale.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `scaleFor(paneWidth: number, presetWidth: number): number` — the CSS scale a pane uses; `1` when the pane is unmeasured or wider than the preset, never more than `1`, and `0` only for a zero preset width.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { scaleFor } from "./scale";

describe("scaleFor", () => {
  it("shrinks a panel narrower than the preset", () => {
    expect(scaleFor(600, 1440)).toBeCloseTo(0.4167, 4);
  });

  it("never scales up", () => {
    expect(scaleFor(1800, 1440)).toBe(1);
    expect(scaleFor(1440, 1440)).toBe(1);
  });

  it("is 1 before the pane is measured", () => {
    expect(scaleFor(0, 1440)).toBe(1);
  });

  it("is 0 for a zero preset width", () => {
    expect(scaleFor(600, 0)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run src/app/dev/compare/scale.test.ts`
Expected: FAIL — cannot resolve `./scale`.

- [ ] **Step 3: Implement `scaleFor` in `src/app/dev/compare/scale.ts`**

Signature `export function scaleFor(paneWidth: number, presetWidth: number): number`. Return `0` when `presetWidth <= 0`; `1` when `paneWidth <= 0`; otherwise `Math.min(1, paneWidth / presetWidth)`. Add a one-paragraph comment naming the compare page as the consumer.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run src/app/dev/compare/scale.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/app/dev/compare/scale.ts src/app/dev/compare/scale.test.ts
git commit -m "feat(dev): add compare-pane scale helper"
```

---

### Task 2: Live URL resolution

**Files:**
- Create: `src/app/dev/compare/live-url.ts`
- Test: `src/app/dev/compare/live-url.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `LIVE_URL_FALLBACK: string` and `resolveLiveUrl(env?: Record<string, string | undefined>): string` — `NEXT_PUBLIC_LIVE_URL` trimmed and stripped of a trailing slash when non-empty, else `LIVE_URL_FALLBACK`. Defaults to `process.env`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { LIVE_URL_FALLBACK, resolveLiveUrl } from "./live-url";

describe("resolveLiveUrl", () => {
  it("falls back to the production domain", () => {
    expect(resolveLiveUrl({})).toBe(LIVE_URL_FALLBACK);
  });

  it("uses the override and strips its trailing slash", () => {
    expect(
      resolveLiveUrl({ NEXT_PUBLIC_LIVE_URL: "https://example.com/" }),
    ).toBe("https://example.com");
  });

  it("trims surrounding whitespace", () => {
    expect(
      resolveLiveUrl({ NEXT_PUBLIC_LIVE_URL: "  https://preview.vercel.app  " }),
    ).toBe("https://preview.vercel.app");
  });

  it("ignores an empty override", () => {
    expect(resolveLiveUrl({ NEXT_PUBLIC_LIVE_URL: "   " })).toBe(
      LIVE_URL_FALLBACK,
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run src/app/dev/compare/live-url.test.ts`
Expected: FAIL — cannot resolve `./live-url`.

- [ ] **Step 3: Implement in `src/app/dev/compare/live-url.ts`**

Set `LIVE_URL_FALLBACK = "https://portfolio-peach-nu-xjkzhn6s2l.vercel.app"` with a comment pointing at `docs/handoffs/2026-11-17-audits-in-flight.md` for why that public domain and not the SSO one. `resolveLiveUrl` reads the env entry, trims it, returns it without trailing slashes when non-empty, else the fallback.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run src/app/dev/compare/live-url.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/app/dev/compare/live-url.ts src/app/dev/compare/live-url.test.ts
git commit -m "feat(dev): resolve the live URL for the compare page"
```

---

### Task 3: Compare view, page and tests

**Files:**
- Create: `src/app/dev/compare/compare-view.tsx`
- Create: `src/app/dev/compare/page.tsx`
- Test: `src/app/dev/compare/compare-view.test.tsx`

**Interfaces:**
- Consumes: `scaleFor` (Task 1), `resolveLiveUrl` and `LIVE_URL_FALLBACK` (Task 2).
- Produces: `CompareView({ liveUrl }: { liveUrl: string })`, the default export `ComparePage`, and `VIEWPORT_PRESETS = [1440, 1024, 390] as const` with `type Preset = (typeof VIEWPORT_PRESETS)[number]`.

- [ ] **Step 1: Write the failing tests**

Assert: two iframes titled `"Live site"` and `"Local site"` with `src` equal to `liveUrl` and `"/"`; both iframes carry `width="1440"` by default; pressing the `390` button sets both to `width="390"`; the live URL is printed; the `"Open live"` link points at `liveUrl` with `target="_blank"`; the page 404s under `NODE_ENV=production`; and the route is noindex.

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ComparePage, { metadata } from "./page";
import { CompareView } from "./compare-view";
import { LIVE_URL_FALLBACK } from "./live-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CompareView", () => {
  it("frames both sites at the default preset", () => {
    render(<CompareView liveUrl="https://live.example" />);

    const live = screen.getByTitle("Live site");
    const local = screen.getByTitle("Local site");

    expect(live).toHaveAttribute("src", "https://live.example");
    expect(local).toHaveAttribute("src", "/");
    expect(live).toHaveAttribute("width", "1440");
    expect(local).toHaveAttribute("width", "1440");
    expect(screen.getAllByText("https://live.example").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /open live/i })).toHaveAttribute(
      "href",
      "https://live.example",
    );
  });

  it("switches both frames to a narrower preset", async () => {
    const user = userEvent.setup();
    render(<CompareView liveUrl="https://live.example" />);

    await user.click(screen.getByRole("button", { name: "390" }));

    expect(screen.getByTitle("Live site")).toHaveAttribute("width", "390");
    expect(screen.getByTitle("Local site")).toHaveAttribute("width", "390");
  });
});

describe("ComparePage", () => {
  it("404s in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => ComparePage()).toThrow(/NEXT_NOT_FOUND/);
  });

  it("stays out of search indexes", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("renders the default live URL in dev", () => {
    render(<ComparePage />);
    expect(screen.getByTitle("Live site")).toHaveAttribute(
      "src",
      LIVE_URL_FALLBACK,
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run src/app/dev/compare/compare-view.test.tsx`
Expected: FAIL — cannot resolve `./compare-view` / `./page`.

- [ ] **Step 3: Implement `src/app/dev/compare/page.tsx`**

Server component with `metadata = { title: "Compare · live", robots: { index: false, follow: false } }`, the production `notFound()` gate, and `<CompareView liveUrl={resolveLiveUrl()} />` inside a `<main>` that the view fills.

- [ ] **Step 4: Implement `src/app/dev/compare/compare-view.tsx`**

Client component. One `main` (`min-h-dvh bg-surface text-on-surface`), a header with title and note, a toolbar, and a `grid gap-4 md:grid-cols-2` of two `Pane`s.

- Header copy: title `Local vs live`; note: each pane is its own browser — hover both; the live pane keeps its own saved theme, the local pane uses yours.
- Toolbar: preset buttons rendered from `VIEWPORT_PRESETS` with `aria-pressed={preset === value}` and the number as the label; one `Open live` link (`target="_blank"`, `rel="noreferrer"`).
- `Pane` props: `{ label: "Live" | "Local", url: string, preset: Preset }`. Renders a bordered surface (`rounded-lg border border-outline-variant bg-surface-container-low`), a header row with the label, the URL in mono text (truncated), and a reload button; then a measured wrapper `relative h-[70vh] overflow-hidden` containing the iframe.
- Iframe: `title` = `${label === "Live" ? "Live" : "Local"} site`, `src` = `url`, `width` = preset, `loading="eager"`, `style={{ height: logicalHeight, transform: \`scale(${scale})\`, transformOrigin: "top left" }}`, class `block border-0 bg-surface`.
- Reload: a per-pane counter used as the iframe `key` (bumping it remounts the frame); presets do not remount.
- Measurement: a `useLayoutEffect` creates a `ResizeObserver` on the wrapper; on each entry read `clientWidth`/`clientHeight`, set `scale = scaleFor(width, preset)` and `logicalHeight = scale > 0 ? Math.ceil(height / scale) : height`. Initial state `{ scale: 1, height: 900 }`, so the frame is sane before the first measurement. Disconnect on cleanup.
- Guard the division when `scale` is `0`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/app/dev/compare`
Expected: PASS (13 tests across the three files).

- [ ] **Step 6: Check formatting, types and lint**

Run: `pnpm exec prettier --check src/app/dev/compare docs/superpowers/specs/2026-11-21-dev-compare-page-design.md`
Then: `pnpm typecheck` and `pnpm lint`.
Expected: all clean.

- [ ] **Step 7: Manual verification against the running dev server**

Open `http://localhost:3000/dev/compare`. Confirm: both sites load; each nav can be hovered independently; `1440 / 1024 / 390` re-render both frames without clipping; reload remounts only its pane; the panes stack below `768px` and stay usable; `Open live` opens the production site. Record the result in the commit message body (`verified: /dev/compare at 1440, 1024, 390`).

- [ ] **Step 8: Commit**

```bash
git add src/app/dev/compare
git commit -m "feat(dev): add local vs live compare page"
```

---

## Review Focus

- **Narrow panes (window drag, stack below `md`):** the scale must shrink below 1 and the frame must stay inside the wrapper with no horizontal scrollbar.
- **Pane height changes:** the logical iframe height must follow the wrapper so the site fills the pane instead of leaving a band of empty space or clipping early.
- **Live URL overrides with a trailing slash or whitespace:** the iframe must not get `//` joins; the override must never be empty.
- **Production build:** `/dev/compare` must 404 and stay out of robots, even though the file ships.
- **Live site blocked or offline:** the pane may stay blank, but the URL label and `Open live` link must still identify where it points.
