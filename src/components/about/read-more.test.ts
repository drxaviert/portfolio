import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(join(process.cwd(), "src", path), "utf8");
const css = read("components/about/read-more.css");
const globals = read("app/globals.css");

/** A `--rm-*` alias's token, in ms. */
function ms(name: string): number {
  const alias = new RegExp(`${name}: var\\((--[\\w-]+)\\);`).exec(css)?.[1];
  expect(alias, name).toBeDefined();

  return parseFloat(new RegExp(`${alias}: ([\\d.]+)ms;`).exec(globals)![1]);
}

describe("the About disclosure's clock", () => {
  it("closes no slower than it opens, the divider's beat included", () => {
    const expand =
      /\.read-more\[data-open\] \.read-more__panel \{[^}]*transition-duration: var\((--[\w-]+)\)/.exec(
        css,
      )![1];
    const open = parseFloat(
      new RegExp(`${expand}: ([\\d.]+)ms;`).exec(globals)![1],
    );
    const close = ms("--rm-collapse-duration");

    expect(open).toBe(400);
    expect(close).toBe(300);
    expect(close + ms("--rm-rule-delay")).toBeLessThan(open);
    // The box closes inside the divider's fade, not before the copy has gone.
    expect(ms("--rm-rule-close")).toBeLessThan(close);
  });

  it("has no duration of its own: every one is a token", () => {
    const rules = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      // A var()'s fallback is for a page without the drawer's tokens.
      .replace(/var\((--[\w-]+),[^()]*(\([^()]*\))?[^()]*\)/g, "var($1)");

    expect(rules).not.toMatch(/\b[1-9]\d*m?s\b/);
  });
});
