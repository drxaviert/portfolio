import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  join(process.cwd(), "src", "components", "work", "entrance.css"),
  "utf8",
)
  .replace(/\s+/g, " ")
  .replace(/\( /g, "(")
  .replace(/ \)/g, ")");

/** The breadcrumb's animation-delay, in ms: the cascade's first beat. */
function leadDelay(): number {
  const rule = css.match(
    /\.wd-expand-layer\[data-reveal="on"\]\s+\.wd-reader-scroll:not\(\.about-reader\)\s+\.wd-reader-back-row\s+\.wd-breadcrumb \{[^}]*animation-delay: (?:calc\()?(\d+)ms/,
  );

  expect(rule).not.toBeNull();

  return Number(rule![1]);
}

describe("entrance tokens", () => {
  it("load with the shell, so no page can open without them", () => {
    // /play imported the sheets that read them and not this one: opened first,
    // its rows ran on the 900ms desktop fallbacks on a phone (pf-h2p.37).
    const shell = readFileSync(
      join(process.cwd(), "src", "components", "work", "drawer-shell.tsx"),
      "utf8",
    );

    expect(shell).toContain('import "./entrance.css";');
  });
});

describe("entrance cascade", () => {
  it("derives every block's delay from its beat number, step token and cap", () => {
    // No hand-written ms per block: min(i, cap) * step, one rule for all.
    expect(css).toContain(
      "--wd-enter-delay: calc( min(var(--wd-enter-i, 0), var(--wd-enter-cap)) * var(--wd-enter-step) );"
        .replace(/\( /g, "(")
        .replace(/ \)/g, ")"),
    );
    expect(css).toMatch(/--wd-enter-cap: 9;/);
    expect(css).toMatch(/--wd-enter-step: var\(--duration-stagger-2\);/);
    expect(css).not.toMatch(/--wd-enter-delay: \d+ms/);
  });

  it("starts with the breadcrumb on beat 0", () => {
    expect(leadDelay()).toBe(0);
  });
});

describe("blur timing", () => {
  /** The text rule's declaration block, off the reveal selector. */
  function textRule(): string {
    const rule = css.match(
      /\.wd-expand-layer\[data-reveal="on"\]\s+:is\(\.wd-intro-title[^{]*\{[^}]*\}/,
    );

    expect(rule).not.toBeNull();

    return rule![0];
  }

  it("runs the defocus on the drawer's curve, through its own token", () => {
    // One curve for the whole entrance now (carousel-step.ts, 900ms quick); the
    // blur keeps its own token so a retune could still split it.
    expect(css).toMatch(/--wd-enter-blur-ease: var\(--ease-step-quick\);/);

    expect(textRule()).toMatch(
      /wd-enter-fade var\(--wd-enter-duration\) var\(--wd-enter-ease\)\s*backwards/,
    );
    expect(textRule()).toMatch(
      /wd-enter-defocus var\(--wd-enter-duration\) var\(--wd-enter-blur-ease\)\s*backwards/,
    );
  });

  it("starts the blur at the panel's defocus strength and resolves it to none", () => {
    // One value for the content and the scroll ruler (reader.css scales it).
    expect(css).toMatch(/--wd-defocus: blur\(10px\);/);
    expect(css).toMatch(
      /@keyframes wd-enter-defocus \{\s*from \{\s*filter: var\(--wd-defocus, blur\(10px\)\);\s*\}\s*to \{\s*filter: none;/,
    );
  });

  it("holds the blur on the same beat as the fade", () => {
    expect(textRule()).toMatch(
      /animation-delay:\s*var\(--wd-enter-delay, 0ms\),\s*var\(--wd-enter-delay, 0ms\);/,
    );
  });
});

describe("phone entrance (pf-h2p.35)", () => {
  /** The declarations of the panel rule under the media query, as a map. */
  function override(query: string): Record<string, string> {
    const at = css.indexOf(`@media ${query} { .wd-reader-panel {`);
    expect(at, query).toBeGreaterThan(-1);
    const body = css.slice(
      css.indexOf(".wd-reader-panel {", at),
      css.indexOf("}", at),
    );

    return Object.fromEntries(
      [...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]),
    );
  }

  /** A duration token's value in ms (globals.css). */
  function ms(value: string): number {
    const name = value.match(/^var\((--[\w-]+)\)$/)?.[1];
    if (!name) return parseFloat(value);
    const globals = readFileSync(
      join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );

    return parseFloat(globals.match(new RegExp(`${name}: (\\d+)ms`))![1]);
  }

  const phone = () =>
    override(
      "(max-width: 767.98px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)",
    );

  it("re-times the shared tokens once, for about 450ms in all", () => {
    const t = phone();
    const beats = Number(t["--wd-enter-cap"]);

    // An index page and every other page run on one phone beat.
    for (const name of ["step", "cap", "duration"]) {
      expect(t[`--wd-index-enter-${name}`]).toBe(t[`--wd-enter-${name}`]);
    }
    expect(ms(t["--wd-enter-step"])).toBe(40);
    expect(
      ms(t["--wd-index-enter-lead"]) +
        beats * ms(t["--wd-enter-step"]) +
        ms(t["--wd-enter-duration"]),
    ).toBe(440);
    // A study to the index: the exit, then the rows.
    expect(
      ms(t["--wd-swap-out"]) +
        beats * ms(t["--wd-enter-step"]) +
        ms(t["--wd-enter-duration"]),
    ).toBeLessThanOrEqual(480);
    // The panel lands before the last block does.
    expect(ms(t["--wd-open-duration"])).toBeLessThan(440);
  });

  it("releases a study at the index's lead (use-morph.ts REVEAL_LEAD_S)", () => {
    const t = phone();
    const morph = readFileSync(
      join(process.cwd(), "src", "components", "work", "use-morph.ts"),
      "utf8",
    );
    const lead = parseFloat(morph.match(/REVEAL_LEAD_S = ([\d.]+)/)![1]) * 1000;

    expect(ms(t["--wd-open-duration"]) - lead).toBe(
      ms(t["--wd-index-enter-lead"]),
    );
  });

  it("drops the blur on phones and on any touch screen", () => {
    expect(override("(max-width: 767.98px), (pointer: coarse)")).toEqual({
      "--wd-defocus": "none",
      "--wd-defocus-out": "none",
    });
  });

  it("is the only phone timing: no page carries its own", () => {
    for (const file of [
      "work/work-list.css",
      "work/page-header.css",
      "work/reader.css",
      "about/about-reader.css",
      "about/read-more.css",
    ]) {
      const source = readFileSync(
        join(process.cwd(), "src", "components", file),
        "utf8",
      );

      expect(source, file).not.toMatch(
        /--wd-((index-)?enter-(step|cap|lead|duration)|open-duration|swap-out|defocus[\w-]*):/,
      );
    }
  });
});

describe("LCP block", () => {
  /** The first two paragraphs' own rule. */
  function firstParagraphRule(): string {
    const rule = css.match(
      /\.wd-expand-layer\[data-reveal="on"\]\s+\.wd-prose:not\(\.about-prose\)\s+> \.wd-p:nth-of-type\(-n \+ 2\) \{[^}]*\}/,
    )?.[0];

    expect(rule).toBeTruthy();

    return rule!;
  }

  it("keeps the full fade and defocus, fading from 0.01 so it counts for LCP", () => {
    // One of the first two paragraphs is the largest text above the fold on a
    // direct load. Chrome ignores opacity 0, so the fade starts at 1%: unseen,
    // but painted at first paint. The blur must still play (it was dropped).
    expect(css).toMatch(
      /@keyframes wd-enter-fade-lcp \{\s*from \{\s*opacity: 0\.01;\s*transform: translateY\(10px\);/,
    );

    const rule = firstParagraphRule();
    expect(rule).toContain("wd-enter-fade-lcp");
    expect(rule).toContain("wd-enter-defocus");
    // Beat and curves come from the shared rule; only the name changes.
    expect(rule).not.toMatch(/animation:/);
  });
});

describe("header band and next-study entrance (pf-3x9.28)", () => {
  it("numbers the header rule with the labels, before the values", () => {
    // The rule carries the same beat number as the kickers (reader-stagger.tsx),
    // and takes its delay from the shared rule like every block.
    expect(css).toMatch(
      /:is\(\.wd-intro-title, \.wd-cells, \.wd-cell \.wd-kicker,/,
    );
    expect(css).toMatch(
      /\.wd-cells::before \{ transform-origin: left center; animation: wd-rule-draw[^}]*animation-delay: var\(--wd-enter-delay, 0ms\);/,
    );
  });

  it("closes the cascade with the next-study link as the last numbered beat", () => {
    expect(css).toMatch(
      /\.wd-reader-main > \.wd-projnav\) \{ --wd-enter-delay: calc\(/,
    );
  });

  it("gives the header rule the fade and defocus as well as the draw", () => {
    // The draw alone left the case-study hairline sharper than the text it
    // enters with: it now fades, blurs and draws in one animation.
    expect(css).toMatch(
      /@keyframes wd-rule-enter \{\s*from \{\s*opacity: 0;\s*filter: var\(--wd-defocus, blur\(10px\)\);\s*transform: scaleX\(0\);/,
    );
    expect(css).toMatch(
      /\.wd-expand-layer\[data-reveal="on"\] \.wd-cells::before \{\s*animation-name: wd-rule-enter;/,
    );
  });
});

describe("study breadcrumb entrance", () => {
  it("rides the cascade's 0ms slot on the reveal, with the same fade and defocus", () => {
    expect(css).toMatch(
      /data-reveal="on"\]\s+\.wd-reader-scroll:not\(\.about-reader\)\s+\.wd-reader-back-row\s+\.wd-breadcrumb \{[^}]*wd-enter-fade[^}]*wd-enter-defocus[^}]*animation-delay: 0ms, 0ms/,
    );
    expect(leadDelay()).toBe(0);
  });
});

/** Every style rule of a stylesheet, with the @media/@supports it sits in. */
function rules(source: string) {
  const out: { selector: string; body: string; context: string }[] = [];
  const stack: string[] = [];
  let text = "";

  for (const char of source.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      stack.push(text.replace(/\s+/g, " ").trim());
      text = "";
    } else if (char === "}") {
      const selector = stack.pop() ?? "";
      if (!selector.startsWith("@")) {
        out.push({ selector, body: text, context: stack.join(" ") });
      }
      text = "";
    } else {
      text += char;
    }
  }

  return out;
}

describe("reduced motion (pf-h2p.41)", () => {
  const root = join(process.cwd(), "src", "components");
  const sheets = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".css"))
    .map((file) => ({ file, source: readFileSync(join(root, file), "utf8") }));

  it("declares every content entrance under no-preference", () => {
    // Not a reset under `reduce`: that has to outrank the rule it undoes, and
    // the breadcrumb's did not, so it rose and blurred for 900ms regardless.
    const entrances = sheets.flatMap(({ file, source }) =>
      rules(source)
        .filter(({ context }) => !context.includes("@keyframes"))
        .filter(({ body }) =>
          /animation(-name)?:[^;]*\bwd-(enter|rule)-/.test(body),
        )
        .map((rule) => ({ file, ...rule })),
    );

    expect(entrances.length).toBeGreaterThan(5);
    expect(
      entrances
        .filter(
          ({ context }) =>
            !context.includes("prefers-reduced-motion: no-preference"),
        )
        .map(({ file, selector }) => `${file}: ${selector}`),
    ).toEqual([]);
  });

  it("keeps the theme switch from outranking the phase row's reduced fade", () => {
    const toggle = sheets.find(({ file }) =>
      file.endsWith("theme-toggle.css"),
    )!;

    for (const visible of ["true", "false"]) {
      const last = rules(toggle.source)
        .filter(
          ({ selector }) =>
            selector ===
            `:root[data-phase-switching] .phase-row[data-visible="${visible}"]`,
        )
        .at(-1)!;

      expect(last.context).toContain("prefers-reduced-motion: reduce");
      expect(last.body).toContain(
        "opacity calc(var(--phase-row-exit-ms) * 1ms)",
      );
      expect(last.body).not.toContain("transform");
    }
  });
});
