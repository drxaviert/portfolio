import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  join(process.cwd(), "src/components/about/read-more.css"),
  "utf8",
);
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("the About disclosure's close", () => {
  it("is Dat's pick, slower than the open on purpose (pf-3x9.164)", () => {
    // Not a leftover: do not "align" it with the site's 300ms close.
    expect(rules).toContain("--rm-collapse-duration: 850ms;");
    expect(rules).toContain(
      "--rm-collapse-ease: cubic-bezier(0.77, 0, 0.175, 1);",
    );
  });

  it("is tuned by one number: every other part is a share of it", () => {
    expect(rules).toContain("--rm-rule-dur: var(--rm-collapse-duration);");
    expect(rules).toContain(
      "--rm-rule-delay: calc(var(--rm-collapse-duration) * 0.06);",
    );
    expect(rules).toContain(
      "--rm-rule-close: calc(var(--rm-collapse-duration) * 0.2);",
    );

    // No other duration is written out; the rest are the scale's tokens. A
    // var()'s fallback is for a page without the drawer's tokens.
    const literals = rules
      .replace(/var\((--[\w-]+),[^()]*(\([^()]*\))?[^()]*\)/g, "var($1)")
      .match(/\b[1-9]\d*m?s\b/g);
    expect(literals).toEqual(["850ms"]);
  });
});

describe("the toggle's box (pf-3x9.194)", () => {
  const rule = (selector: string) =>
    rules.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";

  it("is as wide as the visible label, not the longer one", () => {
    expect(rule(".read-more__labels")).toContain("--rm-text: var(--ul-w0);");
    expect(rule(".read-more__labels")).toContain(
      "width: calc(var(--rm-text) + var(--rm-gap) + var(--rm-chevron));",
    );
    expect(rule(".read-more[data-open] .read-more__labels")).toContain(
      "--rm-text: var(--ul-w1);",
    );
    expect(rule(".read-more__label[aria-hidden]")).toContain(
      "pointer-events: none;",
    );
  });

  it("is the one thing that travels: the chevron and underline ride it", () => {
    expect(rule(".read-more__labels")).toContain(
      "transition: width var(--duration-medium-2) var(--ease-decelerate);",
    );
    // A translate of their own would part from the width after a reversal.
    expect(rule(".read-more__arrow")).toContain("right: 0;");
    expect(rule(".read-more__arrow")).toContain(
      "transform: translateY(-50%) rotate(0deg);",
    );
    expect(rule(".read-more__line")).toContain(
      "right: calc(var(--rm-gap) + var(--rm-chevron));",
    );
  });
});

describe("the moving edge (pf-3x9.164)", () => {
  const moving =
    /\.read-more\[data-moving\] \.read-more__inner \{([^}]*)\}/.exec(rules)![1];

  it("is feathered only while the panel moves, and never under reduced motion", () => {
    expect(rules.match(/mask-image/g)).toHaveLength(1);
    expect(moving).toContain("mask-image: linear-gradient(");
    expect(rules).toMatch(
      /@media \(prefers-reduced-motion: no-preference\) \{\s*\.read-more\[data-moving\] \.read-more__inner/,
    );
    expect(rules).not.toContain("will-change");
  });

  it("is as deep as the copy it cuts off, so it cannot pop in or out", () => {
    expect(moving.replace(/\s+/g, "")).toContain(
      "--edge:max(0px,min(var(--rm-feather),50%,var(--rm-body,0px)-100%));",
    );
  });

  it("widens the masked box and puts the copy back where it was", () => {
    expect(moving).toContain("margin-inline: calc(-1 * var(--rm-spill));");
    expect(moving).toContain("padding-inline: var(--rm-spill);");
  });
});
