import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The drawer's motion law, asserted where CSS is the only implementation:
 * entrances use the entrance curve, chrome exits use ease-in, the drawer's own
 * close fades share the close flight's 300ms CSS ease, and reduced motion is
 * opacity only, 120ms ease-out. A reduced override must restate the whole
 * transition, or a base shorthand keeps its own easing (T8 F1).
 */
function read(name: string) {
  return readFileSync(
    join(process.cwd(), "src", "components", "work", name),
    "utf8",
  ).replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")");
}

const shell = read("drawer-shell.css");
const reader = read("reader.css");
const entrance = read("entrance.css");
const header = read("page-header.css");
const globals = readFileSync(
  join(process.cwd(), "src", "app", "globals.css"),
  "utf8",
);

/** The tokens the drawer CSS now names must still resolve to the old literals. */
describe("motion tokens resolve to the shipped literals", () => {
  it.each([
    ["--ease-decelerate", "ease-out"],
    ["--ease-accelerate", "ease-in"],
    ["--ease-default", "ease"],
    ["--ease-emphasized-decelerate", "cubic-bezier(0.23, 1, 0.32, 1)"],
    ["--ease-expo-out", "cubic-bezier(0.19, 1, 0.22, 1)"],
    ["--ease-exit-in", "cubic-bezier(0.4, 0, 1, 1)"],
    ["--ease-canvas-chrome", "cubic-bezier(0.45, 0, 0.55, 1)"],
    ["--duration-short-2", "120ms"],
    ["--duration-medium-1", "240ms"],
    ["--duration-medium-5", "300ms"],
    ["--duration-medium-8", "700ms"],
    ["--duration-long-4", "1000ms"],
  ])("%s is %s", (name, value) => {
    expect(globals).toContain(`${name}: ${value};`);
  });
});

function reducedMotionBlock(css: string) {
  const at = css.indexOf("@media (prefers-reduced-motion: reduce)");

  return at === -1 ? "" : css.slice(at);
}

describe("drawer motion values", () => {
  it("pins the backdrop and content fades by name", () => {
    expect(shell).toMatch(
      /--wd-backdrop-in: 320ms var\(--ease-decelerate\);/,
    );
    // The close fades run on the close flight's own Stripe timing (carousel-
    // step.ts): backdrop 300ms ease, content 260ms ease (~86% of the 300ms).
    expect(shell).toMatch(
      /--wd-backdrop-out: var\(--duration-medium-5\) var\(--ease-default\);/,
    );
    expect(shell).toMatch(/--wd-content-out: 260ms var\(--ease-default\);/);
    // The desktop shadow crossfade lands with the 300ms close flight.
    expect(shell).toContain("transition: box-shadow var(--duration-medium-5) var(--ease-default);");

    expect(shell).toContain(
      "animation: wd-backdrop-in var(--wd-backdrop-in) both;",
    );
    expect(shell).toContain(
      "animation: wd-backdrop-out var(--wd-backdrop-out) both;",
    );
    expect(shell).toContain("transition: opacity var(--wd-content-out);");
  });

  it("gives the thumb pair the same 150ms ease-in exit", () => {
    expect(reader).toMatch(/--wd-actions-out: var\(--duration-short-3\) var\(--ease-accelerate\);/);
    expect(reader).toContain("transition: opacity var(--wd-actions-out);");
  });

  it("blur-fades the scroll ruler as the content cascade's next beat", () => {
    // The ruler is a sibling of the scroll column, so the column's entrance
    // fade never covered it: it floated at opacity 1 over the whole morph and
    // the whole close. It now joins the content cascade, blurred and on its
    // clock, and leaves on the reader chrome's phase law.
    expect(reader).toMatch(
      /\.wd-reader-actions,\s*\.wd-ruler \{\s*--wd-actions-in: var\(--duration-medium-1\) var\(--ease-emphasized-decelerate\);\s*--wd-actions-out: var\(--duration-short-3\) var\(--ease-accelerate\);\s*--wd-actions-reduced: var\(--duration-short-2\) var\(--ease-decelerate\);/,
    );
    // 8px of its own: the article's 10px is for paragraphs, and Dat chose a
    // strength that visibly smears the ticks at the start.
    expect(reader).toMatch(/--wd-ruler-blur: 8px;/);
    // The next 80ms step after the last content block's 480ms beat.
    expect(reader).toMatch(
      /--wd-ruler-enter-delay: calc\(\s*\(var\(--wd-enter-cap, 9\) \+ 1\) \* var\(--wd-enter-step, 80ms\)\s*\);/,
    );
    // In: held invisible until the content is released, then the content's own
    // duration and curve for the move and the defocus alike.
    expect(reader).toMatch(
      /\[data-reveal="pending"\] \.wd-ruler,\s*\.wd-expand-layer\[data-phase="closing"\] \.wd-ruler \{\s*opacity: 0;\s*filter: blur\(var\(--wd-ruler-blur\)\);\s*pointer-events: none;/,
    );
    expect(reader).toMatch(
      /\[data-reveal="on"\]:not\(\[data-phase="closing"\]\) \.wd-ruler \{\s*opacity: 1;\s*filter: none;\s*transition:\s*opacity var\(--wd-enter-duration\) var\(--wd-enter-blur-ease\),\s*filter var\(--wd-enter-duration\) var\(--wd-enter-blur-ease\);\s*transition-delay: var\(--wd-ruler-enter-delay\);/,
    );
    // Out: its own 160ms ease-out, not the thumbs' 150ms ease-in.
    expect(reader).toMatch(/--wd-ruler-out: var\(--duration-short-4\) var\(--ease-decelerate\);/);
    expect(reader).toMatch(
      /\[data-phase="closing"\] \.wd-ruler \{\s*transition:\s*opacity var\(--wd-ruler-out\),\s*filter var\(--wd-ruler-out\);/,
    );
    // Reduced motion: no blur in either state, an opacity-only fade, no delay.
    const reduced = reducedMotionBlock(reader);
    expect(reduced).toMatch(
      /\[data-reveal="pending"\] \.wd-ruler,\s*\.wd-expand-layer\[data-phase="closing"\] \.wd-ruler \{\s*filter: none;/,
    );
    expect(reduced).toMatch(
      /\[data-reveal="on"\]:not\(\[data-phase="closing"\]\) \.wd-ruler,\s*\.wd-expand-layer\[data-phase="closing"\] \.wd-ruler \{\s*transition: opacity var\(--wd-actions-reduced\);\s*transition-delay: 0s;/,
    );
  });

  it("restates the whole transition under reduced motion", () => {
    const reduced = reducedMotionBlock(shell);

    expect(shell).toMatch(
      /--wd-fade-reduced: var\(--duration-short-2\) var\(--ease-decelerate\);/,
    );
    expect(reduced).toContain("transition: opacity var(--wd-fade-reduced);");
    expect(reduced).not.toContain("transition-duration");
    expect(reduced).toContain(
      "animation: wd-backdrop-out var(--wd-fade-reduced) both;",
    );
  });

  it("keeps the reduced thumb-pair close at 120ms ease-out", () => {
    const reduced = reducedMotionBlock(reader);

    expect(reader).toMatch(
      /--wd-actions-reduced: var\(--duration-short-2\) var\(--ease-decelerate\);/,
    );
    expect(reduced).toContain("transition: opacity var(--wd-actions-reduced);");
    expect(reduced).not.toContain("transition-duration");
  });

  it("runs the blur reveal on one even beat, in reading order", () => {
    // The move and the defocus share the drawer's curve and 900ms (carousel-
    // step.ts); the beat below is what orders the cascade.
    expect(entrance).toMatch(
      /--wd-enter-ease: var\(--ease-step-quick\);/,
    );
    expect(entrance).toMatch(
      /--wd-enter-blur-ease: var\(--ease-step-quick\);/,
    );
    expect(entrance).toMatch(/--wd-enter-duration: 900ms;/);
    expect(entrance).toMatch(
      /@keyframes wd-enter-fade \{\s*from \{\s*opacity: 0;\s*transform: translateY\(10px\);\s*\}\s*to \{\s*opacity: 1;\s*transform: none;/,
    );
    expect(entrance).toMatch(
      /animation:\s*wd-enter-fade var\(--wd-enter-duration\) var\(--wd-enter-ease\)\s*backwards,\s*wd-enter-defocus var\(--wd-enter-duration\) var\(--wd-enter-blur-ease\)\s*backwards;/,
    );

    // One 80ms beat, numbered in reading order (reader-stagger.tsx), capped.
    expect(entrance).toMatch(/--wd-enter-cap: 9;/);
    expect(entrance).toMatch(
      /min\(\s*var\(--wd-enter-i, 0\),\s*var\(--wd-enter-cap\)\s*\)/,
    );
    expect(entrance).not.toMatch(/--wd-enter-delay: \d+ms/);
    expect(entrance).not.toContain("wd-hero");
  });

  it("has no entrance switch left", () => {
    const entrance = read("entrance.css");

    expect(entrance).not.toContain("data-entrance");
    expect(entrance).not.toContain("wd-blur-in");
  });

  it("plays the study-to-study entrance from its first frame", () => {
    const entrance = read("entrance.css");

    // No head start: the incoming article takes the open's own beat whole.
    expect(entrance).not.toContain("--wd-beat-lead");
    expect(entrance).toMatch(
      /animation-delay:\s*var\(--wd-enter-delay, 0ms\),\s*var\(--wd-enter-delay, 0ms\);/,
    );
  });

  it("enters the index rows on the case study beat", () => {
    const index = read("work-index.css");
    const list = read("work-list.css");

    // No container fade gates the index behind the drawer's reveal beat.
    expect(index).not.toMatch(/\.wd-index-scroll \{\s*opacity: 0;/);
    // Rows are held until the entrance is armed on the reveal beat.
    expect(list).toMatch(
      /\[data-phase="opening"\]:not\(\[data-reveal="settled"\]\)\s*:is\(\.wd-work-column, \.about-entrance\):not\(\[data-work-anim="on"\], \[data-return\] \*\)\s*:is\(\.wd-work-row-item, \.wd-section-copy, \.wd-breadcrumb, \.wd-index-header, \.wd-work-pill, .*?\) \{\s*opacity: 0;/,
    );
    // The rows play the case study's entrance: rise + defocus, 80ms apart.
    expect(list).toMatch(/wd-enter-fade var\(--wd-enter-duration, 900ms\)/);
    expect(list).toMatch(/wd-enter-defocus var\(--wd-enter-duration, 900ms\)/);
    expect(list).toMatch(
      /--work-enter-delay: calc\(\s*var\(--work-enter-lead, 0ms\) \+ var\(--work-hold, 0ms\) \+\s*min\(var\(--work-enter-i, 0\) \+ 1, var\(--wd-enter-list-cap, 999\)\) \*\s*var\(--wd-enter-step, 80ms\)\s*\);/,
    );
    // Armed as the open starts, after a 300ms lead.
    expect(list).toMatch(/\[data-work-lead\] \{\s*--work-enter-lead: var\(--wd-enter-lead, 300ms\);/);
    expect(entrance).toMatch(/--wd-enter-lead: var\(--duration-medium-5\);/);
  });

  it("goes back with the study's exit alone, over an index at rest", () => {
    const shell = read("drawer-shell.css");

    // The leaving study covers what it leaves over; its motion is the exit's.
    expect(shell).toMatch(
      /\.wd-drawer-view\[data-leave="index"\] \{\s*background: var\(--surface-container-low\);\s*animation: wd-study-out var\(--wd-swap-out, 300ms\) var\(--ease-decelerate\) both;/,
    );
    // The dev-only ?exit=<ms> re-times the exit and the wait for it together.
    expect(entrance).toMatch(
      /--wd-swap-out: var\(--wd-exit-override, var\(--duration-medium-5\)\);/,
    );
    expect(entrance).toMatch(
      /--wd-swap-out: var\(--wd-exit-override, var\(--duration-short-6\)\);/,
    );
  });

  it("runs the content entrance on the carousel's step", () => {
    // The carousel's step: 900ms on "quick" (carousel-settings.ts), for the move
    // and the defocus alike. Nothing else about the entrance changes: same
    // keyframes, same beat.
    expect(entrance).toMatch(
      /\.wd-reader-panel \{\s*\/\*[^*]*\*\/\s*--wd-enter-ease: var\(--ease-step-quick\);\s*--wd-enter-blur-ease: var\(--ease-step-quick\);\s*--wd-enter-duration: 900ms;/,
    );
    // The move is still the rise + defocus pair, not a motion of its own.
    expect(entrance).toMatch(
      /@keyframes wd-enter-fade \{\s*from \{\s*opacity: 0;\s*transform: translateY\(10px\);/,
    );
    expect(entrance).toContain("@keyframes wd-enter-defocus");
    expect(entrance).not.toContain("wd-enter-slide");
    expect(entrance).not.toContain("translateX");
    // No variant plumbing is left anywhere in the motion code.
    expect(entrance).not.toContain("data-motion");
  });

  it("leaves the reduced-motion entrance untouched", () => {
    const reduced = reducedMotionBlock(entrance);

    // One opacity pass on the column. The blocks' own animations only exist
    // under no-preference (entrance.test.ts), so there is nothing to reset.
    expect(reduced).toMatch(
      /\.wd-reader-scroll \{\s*transition: opacity var\(--wd-fade-reduced\);/,
    );
    expect(reduced).not.toContain("animation");
    expect(reduced).not.toContain("--wd-enter-duration");
  });

  it("opens the dock's last-mode tooltip inward instead of into the viewport edge", () => {
    const dock = read("../nav/nav-dock.css");

    expect(dock).toMatch(
      /\.wd-nav-dock\[data-nav-state="reader"\] \.nav-tooltip \{[^}]*top: calc\(100% \+ 8px\);/,
    );
    expect(dock).toMatch(
      /\.wd-nav-dock\s+\[data-mode-track\]\s*\.segment:last-child\s*\.segment-tooltip \{[^}]*right: 0;/,
    );
  });

  it("keeps the UA focus ring off the programmatically focused title only", () => {
    expect(header).toMatch(/\.wd-page-title:focus \{\s*outline: none;/);
    // Nothing else loses a ring: the interactive controls keep theirs.
    expect(reader).toContain(".wd-reader-action:focus-visible {");
    expect(reader).toContain(".wd-rail-top:focus-visible");
  });
});
