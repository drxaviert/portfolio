import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every lightbox that steps between items does it with useLightboxSwitch
 * (docs/design-system/lightbox-switch.md). This fails when one brings a switch of
 * its own, or the shared one loses what was learnt about it.
 */

const root = join(process.cwd(), "src");
const read = (path: string) =>
  readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const code = (path: string) =>
  read(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
const files = (readdirSync(root, { recursive: true }) as string[])
  .map((path) => path.replace(/\\/g, "/"))
  .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path));

/** A dialog that takes the left and right arrow keys: it steps. */
const STEPPING = files.filter((path) => {
  const source = code(path);
  return (
    /<dialog\b|role="dialog"/.test(source) &&
    /ArrowLeft/.test(source) &&
    /ArrowRight/.test(source)
  );
});

describe("one switch for every lightbox", () => {
  it("knows the lightboxes that step", () => {
    expect(STEPPING.sort()).toEqual([
      "components/canvas/focus-viewer.tsx",
      "components/design-system/lightbox-demo.tsx",
      "components/work/media-zoom.tsx",
    ]);
  });

  it.each(STEPPING)("%s steps with the shared one", (path) => {
    const source = code(path);
    expect(source).toMatch(/useLightboxSwitch\(\{/);
    for (const mark of [
      "data-lightbox-switch",
      "data-switch-frame",
      "{...pageProps(page)}",
      // The room every picture is fitted to (area.css).
      'className="lightbox-area"',
    ]) {
      expect(source).toContain(mark);
    }
    // What the two had before: a crossfade of React's own.
    expect(source).not.toMatch(/AnimatePresence|startViewTransition/);
  });

  it("is reached through the hook, never by its parts", () => {
    const users = files.filter(
      (path) =>
        !path.startsWith("components/lightbox/") &&
        /\bcreateMorph\b|\bupdateStage\b/.test(code(path)),
    );
    expect(users).toEqual([]);
  });

  it("has its timing in one stylesheet, from the tokens", () => {
    const css = read("components/lightbox/lightbox-switch.css");
    const [rest, reduced] = css.split("@media (prefers-reduced-motion");
    for (const line of [
      "--lightbox-step: var(--duration-medium-5);",
      "--lightbox-step-ease: var(--ease-default);",
      "--lightbox-step-fade: var(--duration-short-6);",
      "--lightbox-step-fade-ease: var(--ease-step-quick);",
    ]) {
      expect(rest).toContain(line);
    }
    expect(reduced).toContain("--lightbox-step: var(--duration-short-4);");

    const sheets = (readdirSync(root, { recursive: true }) as string[])
      .map((path) => path.replace(/\\/g, "/"))
      .filter((path) => path.endsWith(".css"))
      .filter((path) => /--lightbox-step[\w-]*:/.test(read(path)));
    expect(sheets).toEqual(["components/lightbox/lightbox-switch.css"]);
  });
});
