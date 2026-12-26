import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ANNOTATION_FPS,
  BOIL_EVERY_FRAMES,
} from "@/components/about/annotation-timeline";
import {
  PEEK_EASING,
  TURN_EASING,
} from "@/components/home/carousel/hover-peek";
import { HORIZON_HOME_LISTENING } from "@/components/horizon/horizon-preset";
import { TOOLTIP_WARM_MS } from "@/components/nav/use-tooltip-warm";
import { DRAWER_CLOSE_S } from "@/components/work/carousel-step";
import { GLIDE_EASE } from "@/components/work/row-glide";
import { EASE_OUT } from "@/components/work/work-filter-motion";
import { homeFramesCss } from "./home-frames";
import { THEME_INIT_SCRIPT } from "./theme-script";
import { THEME_COLOR } from "./theme";
import type { Phase } from "./theme";

/**
 * The drift test (pf-5lp.70). The design-system docs describe globals.css, and
 * globals.css wins (ADR 0004); this fails when the two part, so a doc cannot
 * go stale quietly. It reads files only. What it cannot check is prose: when a
 * mechanism changes, search docs/design-system and specs for the old one.
 *
 * How to add or change a token: docs/design-system/changing-tokens.md.
 */

const root = process.cwd();
const read = (path: string) =>
  readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const list = (dir: string) =>
  (readdirSync(join(root, dir), { recursive: true }) as string[]).map(
    (path) => `${dir}/${path.replace(/\\/g, "/")}`,
  );

/* ------------------------------- the lists -------------------------------- */

/** The 2026-11 Figma record: kept as it was, never updated. */
const HISTORICAL = ["docs/design-system/tokens.md"];

/** Names a doc may use though no code has them, and why. */
const DOC_ONLY_NAMES: Record<string, string> = {
  "--frame-gap": "spacing-layout.md says it no longer exists",
  "--label": "a flag of the bd command",
  "--token": "the placeholder in changing-tokens.md",
};

/** Only some phases set these; every reader has a fallback. */
const PARTIAL_PHASE_TOKENS = ["--horizon-1-listen-damp"];

/**
 * Tokens nothing on a public page reads, by reason. A new token without a
 * reader fails the test: give it one, or do not add it. Deleting one of these
 * is Dat's call. One that gains a reader must leave the list, and a token read
 * only by another unread one (the tracker ramp's primitives) needs no entry.
 */
const UNREAD: Record<string, string[]> = {
  "kept on purpose after their widgets went (pf-h2p.57)": [
    "--tracker-0",
    "--tracker-1",
    "--tracker-2",
    "--tracker-3",
    "--tracker-4",
    "--play-bg-top",
    "--play-bg-mid",
    "--play-bg-bottom",
    "--play-strand",
    "--play-glow",
  ],
  "read by the dev-only pages (/design-system, /dev)": [
    "--breakpoint-ds-rail",
    "--on-primary",
    "--secondary",
    "--text-3xl",
    "--text-4xl",
    "--text-title",
  ],
  "read through a TypeScript twin, checked below": [
    "--boil-interval",
    "--ease-exit-in",
    "--ease-expo-out",
  ],
  "read by Tailwind itself": ["--font-sans"],
  "no reader left; proposed for deletion (pf-5lp.70)": [
    "--page-pad",
    "--reader-col-gap",
    "--reader-grid",
    "--palette-amber-800",
    "--palette-blue-400",
    "--palette-rose-50",
  ],
};

/** Table rows whose value is a description, not a value to compare. */
const PROSE_VALUES = ["--frame-face", "--frame-mount"];

/** Files that read a primitive or the phase, and why. */
const PHASE_AWARE: Record<string, string> = {
  "src/components/home/home-cards.tsx": "the unused WorkSlivers (pf-h2p.66)",
  "src/components/home/now-playing-card.css":
    "the scrubber thumb's shadow: black in every phase",
  "src/components/horizon/cosmic-sky.css":
    "draws a different picture per phase (stars or aurora), not a colour",
  "src/components/horizon/horizon-motion.css":
    "a registered number that drives the glow's Night blend",
};

/* -------------------------------- parsing --------------------------------- */

type Rule = { at: string[]; selector: string; body: [string, string][] };

/** A stylesheet as flat rules, comments out. Enough CSS for our own files. */
function parseCss(source: string): Rule[] {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const stack: { prelude: string; body: [string, string][] }[] = [];
  let text = "";
  let depth = 0;

  const declare = () => {
    const colon = text.indexOf(":");
    if (colon > 0 && stack.length > 0) {
      stack[stack.length - 1].body.push([
        text.slice(0, colon).trim(),
        text.slice(colon + 1).trim(),
      ]);
    }
    text = "";
  };

  for (const char of css) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;

    if (char === "{" && depth === 0) {
      stack.push({ prelude: text.trim().replace(/\s+/g, " "), body: [] });
      text = "";
    } else if (char === "}" && depth === 0) {
      declare();
      const { prelude, body } = stack.pop()!;
      rules.push({
        at: stack.map((open) => open.prelude),
        selector: prelude,
        body,
      });
    } else if (char === ";" && depth === 0) {
      declare();
    } else {
      text += char;
    }
  }

  return rules;
}

/** One spelling per value: `.6` is `0.6`, and spacing does not count. */
const normalize = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/\s*([(),/])\s*/g, "$1")
    .replace(/(^|[^\d.])\.(\d)/g, "$10.$2")
    .trim();

const globals = parseCss(read("src/app/globals.css"));
const PHASES = Object.keys(THEME_COLOR) as Phase[];

const isRootRule = ({ at, selector }: Rule) =>
  at.length === 0 && (selector === ":root" || selector.startsWith("@theme"));

/** Every custom property globals.css sets for all phases, at every width. */
const base = new Map<string, string>();
for (const rule of globals.filter(isRootRule)) {
  for (const [name, value] of rule.body) {
    if (name.startsWith("--")) base.set(name, value);
  }
}

/** The tokens each phase block sets. Day's block is also `:root`'s. */
const phases = Object.fromEntries(
  PHASES.map((phase) => {
    const tokens = new Map<string, string>();
    for (const { at, selector, body } of globals) {
      const parts = selector.split(",").map((part) => part.trim());
      if (at.length > 0 || !parts.includes(`[data-phase="${phase}"]`)) continue;
      for (const [name, value] of body) {
        if (name.startsWith("--")) tokens.set(name, value);
      }
    }
    return [phase, tokens];
  }),
) as Record<Phase, Map<string, string>>;

/** Every token globals.css defines, bridge (`--color-*`) and modifiers out. */
const globalTokens = [
  ...new Set(
    globals.flatMap(({ body }) =>
      body.map(([name]) => name).filter((name) => name.startsWith("--")),
    ),
  ),
].filter((name) => !name.startsWith("--color-") && !/^--.+--/.test(name));

/* --------------------------------- files ---------------------------------- */

const sourceFiles = list("src").filter((path) => /\.(css|tsx?)$/.test(path));
const scriptFiles = list("scripts").filter((path) => /\.(mjs|ts)$/.test(path));
const isShipped = (path: string) =>
  !/\.test\./.test(path) &&
  !path.startsWith("src/app/dev/") &&
  !path.startsWith("src/components/dev/");
/** Shipped, and not the dev-only /design-system page, which shows every token. */
const isPublic = (path: string) =>
  isShipped(path) &&
  !path.startsWith("src/components/design-system/") &&
  !path.startsWith("src/app/(site)/(drawer)/design-system/") &&
  path !== "src/lib/design-system-content.ts";

const withoutComments = (source: string) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const code = new Map(
  sourceFiles.map((path) => [path, withoutComments(read(path))]),
);

const docs = [
  ...list("docs/design-system").filter((path) => path.endsWith(".md")),
  ...list("specs").filter((path) => path.endsWith(".md")),
].filter((path) => !HISTORICAL.includes(path));

/* --------------------------------- tables --------------------------------- */

type Cell = { doc: string; line: number; token: string; cell: string };

const spans = (cell: string) =>
  [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
const splitRow = (line: string) =>
  line
    .replace(/^\s*\|/, "")
    .replace(/\|\s*$/, "")
    .split(" | ")
    .map((cell) => cell.trim());

/**
 * Every `| --token | value |` pair in the docs' tables, by column heading. A
 * table may repeat the pair ("Token | Value | Token | Value") or have one
 * column per phase; "Day / Dawn / Dusk" stands for three.
 */
function tableCells(): {
  plain: Cell[];
  perPhase: (Cell & { phase: Phase })[];
} {
  const plain: Cell[] = [];
  const perPhase: (Cell & { phase: Phase })[] = [];

  for (const doc of docs) {
    let head: string[] | null = null;

    read(doc)
      .split("\n")
      .forEach((line, index, lines) => {
        if (!line.trim().startsWith("|")) {
          head = null;
          return;
        }
        const row = splitRow(line);
        if (!head) {
          head = /^\s*\|[\s|:-]+\|\s*$/.test(lines[index + 1] ?? "")
            ? row
            : null;
          return;
        }

        const at = { doc, line: index + 1 };
        const headings = head.map((name) => name.toLowerCase());
        row.forEach((cell, column) => {
          const names = spans(cell);
          if (names.length !== 1 || cell !== `\`${names[0]}\``) return;
          const token = names[0];
          if (!/^--[\w-]+$/.test(token)) return;

          if (column === 0) {
            headings.forEach((heading, phaseColumn) => {
              const named = heading
                .split("/")
                .map((name) => name.trim() as Phase);
              if (named.every((name) => PHASES.includes(name))) {
                for (const phase of named) {
                  perPhase.push({
                    ...at,
                    token,
                    phase,
                    cell: row[phaseColumn] ?? "",
                  });
                }
              }
            });
          }
          if (headings[column + 1] === "value") {
            plain.push({ ...at, token, cell: row[column + 1] });
          }
        });
      });
  }

  return { plain, perPhase };
}

const cells = tableCells();

/** A documented value as CSS: `blue-600` is `var(--palette-blue-600)`. */
function documented(cell: string): { value: string; literal?: string } | null {
  const [first, second] = spans(cell);
  if (!first) return null;

  const primitive = (step: string) =>
    base.has(`--palette-${step}`) ? `var(--palette-${step})` : null;
  if (cell.startsWith("mix ")) {
    const [to, percent] = second.split(" ");
    return {
      value: `color-mix(in oklab, ${primitive(first)}, ${primitive(to)} ${percent})`,
    };
  }

  const step = primitive(first);
  return step ? { value: step, literal: second } : { value: first };
}

/* ---------------------------------- tests --------------------------------- */

describe("the docs' token tables match globals.css", () => {
  it("reads the tables at all", () => {
    expect(cells.plain.length).toBeGreaterThan(180);
    expect(cells.perPhase.length).toBeGreaterThan(140);
  });

  it("has the values the code runs", () => {
    const wrong = cells.plain
      .filter(({ token }) => base.has(token) && !PROSE_VALUES.includes(token))
      .flatMap(({ doc, line, token, cell }) => {
        const says = spans(cell).map(normalize);
        const value = normalize(base.get(token)!);
        return says.includes(value)
          ? []
          : [`${doc}:${line} ${token} says ${cell}; globals.css: ${value}`];
      });

    expect(wrong).toEqual([]);
  });

  it("has the value of every phase", () => {
    const wrong = cells.perPhase
      .filter(({ token }) => !PROSE_VALUES.includes(token))
      .flatMap(({ doc, line, token, phase, cell }) => {
        const where = `${doc}:${line} ${token} in ${phase}`;
        const value = phases[phase].get(token);
        if (cell === "not set") {
          return value ? [`${where} says not set; globals.css: ${value}`] : [];
        }
        if (cell === "as Day") {
          return value && value === phases.day.get(token)
            ? []
            : [`${where} says as Day; globals.css: ${value}`];
        }
        const says = documented(cell);
        if (!says || !value || normalize(says.value) !== normalize(value)) {
          return [`${where} says ${cell}; globals.css: ${value}`];
        }

        // `neutral-200` `#e5e5e5`: the literal is the primitive's own value.
        const step = says.value.match(/^var\((--palette-[\w-]+)\)$/)?.[1];
        return says.literal &&
          normalize(says.literal) !== normalize(base.get(step!)!)
          ? [`${where} says ${says.literal}; ${step}: ${base.get(step!)}`]
          : [];
      });

    expect(wrong).toEqual([]);
  });

  it("has the ring glow of every phase", () => {
    const color = read("docs/design-system/color.md");

    for (const phase of PHASES) {
      const name = phase[0].toUpperCase() + phase.slice(1);
      const row = color
        .split("\n")
        .find((line) => line.startsWith(`| ${name} | \`linear-gradient`));

      expect(normalize(spans(row!)[0])).toBe(
        normalize(phases[phase].get("--horizon-ring-glow")!),
      );
    }
  });
});

describe("token names", () => {
  it("exist in the code when a doc names them", () => {
    // The scripts' own flags (`pnpm post --local`) look the same.
    const everything = [...code.values(), ...scriptFiles.map(read)].join("\n");
    const known = new Set(everything.match(/--[a-zA-Z][\w-]*/g));
    const isKnown = (name: string) =>
      known.has(name) ||
      name in DOC_ONLY_NAMES ||
      // A family: `--ease-*`, `--breakpoint-<name>`, `--art-fallback-…`.
      (name.endsWith("-") &&
        [...known].some((other) => other.startsWith(name)));

    const unknown = docs.flatMap((doc) =>
      read(doc)
        .split("\n")
        .flatMap((line, index) =>
          (line.match(/(?<![\w-])--[a-z][\w-]*\w(?:-(?=[*<`{ …]))?/g) ?? [])
            .filter((name) => !isKnown(name))
            .map((name) => `${doc}:${index + 1} ${name}`),
        ),
    );

    expect(unknown).toEqual([]);
  });

  it("are written down in a living doc when globals.css defines them", () => {
    const text = docs
      .filter((doc) => doc.startsWith("docs/design-system/"))
      .map(read)
      .join("\n");
    const named = new Set(text.match(/--[a-zA-Z][\w-]*/g));

    expect(globalTokens.filter((name) => !named.has(name))).toEqual([]);
  });

  it("are the same in all four phase blocks", () => {
    const names = (phase: Phase) =>
      [...phases[phase].keys()]
        .filter((name) => !PARTIAL_PHASE_TOKENS.includes(name))
        .sort();

    for (const phase of PHASES) expect(names(phase)).toEqual(names("day"));
  });
});

describe("components read roles", () => {
  const offenders = (pattern: RegExp, keep = isPublic) =>
    [...code]
      .filter(([path]) => keep(path) && path !== "src/app/globals.css")
      .filter(([path]) => !(path in PHASE_AWARE))
      .filter(([, source]) => pattern.test(source))
      .map(([path]) => path);

  it("never a primitive", () => {
    expect(offenders(/var\(--palette-/)).toEqual([]);
  });

  it("never the phase", () => {
    // A stylesheet that selects on the phase, or a `dark:` utility.
    expect(
      offenders(
        /\[data-phase="(?:dawn|day|dusk|night)"\][^{}]*\{|(?:^|[\s,}])\.dark\b[^{}]*\{|["'`\s]dark:[a-z]/,
      ),
    ).toEqual([]);
  });
});

describe("tokens have readers", () => {
  /** Tailwind utilities that read a theme token by name. */
  const utilities: [RegExp, (name: string) => string][] = [
    [/^--text-/, (name) => `text-${name}`],
    [/^--radius-/, (name) => `rounded(?:-[trblse]{1,2})?-${name}`],
    [/^--leading-/, (name) => `leading-${name}`],
    [/^--breakpoint-/, (name) => `${name}:`],
    [/^--font-/, (name) => `font-${name}`],
    [/^--ease-/, (name) => `ease-${name}`],
  ];

  const files = [...code].filter(
    ([path]) => isPublic(path) && path !== "src/app/globals.css",
  );
  const text = files.map(([, source]) => source).join("\n");
  /** `--horizon-blob-${blob}-top` reads a family; it becomes a pattern. */
  const built = [
    ...new Set(text.match(/--[a-z][\w-]+(?:\$\{[^}]*\}[\w-]*)+/g)),
  ].map((name) => new RegExp(`^${name.replace(/\$\{[^}]*\}/g, "[\\w-]+")}$`));
  const named = new Set(
    [...text.matchAll(/(?:var\(\s*|\(length:|["'`(])(--[a-zA-Z][\w-]*)/g)].map(
      (match) => match[1],
    ),
  );
  // What globals.css itself uses, outside a token's own definition.
  for (const { body } of globals) {
    for (const [name, value] of body) {
      if (name.startsWith("--")) continue;
      for (const [, token] of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
        named.add(token);
      }
    }
  }
  const hasUtility = (token: string) => {
    const bridge = `--color-${token.slice(2)}`;
    if (
      base.has(bridge) &&
      new RegExp(`-${token.slice(2)}(?![\\w-])`).test(text)
    )
      return true;
    return utilities.some(
      ([family, utility]) =>
        family.test(token) &&
        new RegExp(
          `(?<![\\w-])${utility(token.replace(family, ""))}(?![\\w-])`,
        ).test(text),
    );
  };

  /** Follows a used token into the tokens its values are made of. */
  const reached = new Set<string>();
  const visit = (token: string) => {
    if (reached.has(token)) return;
    reached.add(token);
    for (const { body } of globals) {
      for (const [name, value] of body) {
        if (name !== token) continue;
        for (const [, next] of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
          visit(next);
        }
      }
    }
  };
  for (const token of globalTokens) {
    if (
      named.has(token) ||
      hasUtility(token) ||
      built.some((pattern) => pattern.test(token))
    )
      visit(token);
  }

  it("on a public page, or a reason not to", () => {
    const readByAToken = new Set(
      globals.flatMap(({ body }) =>
        body
          .filter(([name]) => /^--(?!color-)/.test(name))
          .flatMap(([, value]) =>
            [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name]) => name),
          ),
      ),
    );
    const unread = globalTokens.filter(
      (token) => !reached.has(token) && !readByAToken.has(token),
    );

    expect(unread.sort()).toEqual(Object.values(UNREAD).flat().sort());
  });
});

describe("the docs' source references", () => {
  it("never cite a line number", () => {
    const cited = docs.flatMap((doc) =>
      read(doc)
        .split("\n")
        .flatMap((line, index) =>
          (
            line.match(
              /[\w/.-]+\.(?:tsx?|css|mjs):\d+|`:\d+(?:-\d+)?`|\(`:root`, \d+-\d+\)/g,
            ) ?? []
          ).map((reference) => `${doc}:${index + 1} ${reference}`),
        ),
    );

    expect(cited).toEqual([]);
  });

  it("name files and symbols that exist", () => {
    const byName = new Map<string, string[]>();
    for (const path of [...sourceFiles, ...scriptFiles]) {
      const name = path.split("/").pop()!;
      byName.set(name, [...(byName.get(name) ?? []), path]);
    }

    const broken = docs.flatMap((doc) =>
      read(doc)
        .split("\n")
        .flatMap((line, index) =>
          // `file.ts` `symbol`, or `file.ts` — `symbol`, and the list after it.
          [
            ...line.matchAll(
              /`((?:[\w()[\]-]+\/)*[\w-]+\.(?:tsx?|css))`((?:(?: [—-]|:)? `[^`]+`(?:, `[^`]+`(?! `| [—-]))*)?)/g,
            ),
          ].flatMap(([, file, rest]) => {
            const where = `${doc}:${index + 1} ${file}`;
            const candidates = (
              byName.get(file.split("/").pop()!) ?? []
            ).filter((path) => path.endsWith(file));
            if (candidates.length === 0) return [`${where} does not exist`];

            const text = candidates.map(read).join("\n");
            return spans(rest)
              .flatMap(
                // A name, or the first class or attribute of a selector.
                (symbol) =>
                  symbol.match(/^(?:[A-Za-z_]\w+$|--[\w-]+|\.[\w-]+)/) ?? [],
              )
              .filter((symbol) => !text.includes(symbol))
              .map((symbol) => `${where} has no ${symbol}`);
          }),
        ),
    );

    expect(broken).toEqual([]);
  });
});

/**
 * Values TypeScript keeps beside a token, because it needs them before the
 * stylesheet loads, inside a commit or on a clock no stylesheet plays.
 */
describe("values written in TypeScript and in CSS", () => {
  const ms = (token: string) => parseFloat(base.get(token)!);
  const constant = (path: string, name: string) =>
    code.get(path)!.match(new RegExp(`${name}\\b[^=]*=\\s*([^;]+);`))![1];

  it("the browser's bar is --surface", () => {
    for (const phase of PHASES) {
      const step = phases[phase]
        .get("--surface")!
        .match(/var\((--[\w-]+)\)/)![1];

      expect(THEME_COLOR[phase]).toBe(base.get(step));
    }
    expect(THEME_INIT_SCRIPT).toContain(
      `phase==="night"?"${THEME_COLOR.night}":"${THEME_COLOR.day}"`,
    );
  });

  it("the crossfade's fallback is its token", () => {
    expect(base.get("--horizon-transition-duration")).toBe(
      "var(--duration-long-1)",
    );
    expect(
      Number(constant("src/lib/theme.ts", "DEFAULT_PHASE_SWITCH_MS")),
    ).toBe(ms("--duration-long-1"));
  });

  it("the tooltips' warm-up is --duration-medium-5", () => {
    expect(TOOLTIP_WARM_MS).toBe(ms("--duration-medium-5"));
  });

  it("the site's 300ms close is --duration-medium-5", () => {
    expect(DRAWER_CLOSE_S * 1000).toBe(ms("--duration-medium-5"));
    expect(
      Number(constant("src/components/work/media-zoom.tsx", "CLOSE_MS")),
    ).toBe(ms("--duration-medium-5"));
  });

  it("the theme toggle's timings are their tokens", () => {
    const toggle = "src/components/theme/theme-toggle.tsx";
    const text = (name: string) => constant(toggle, name).replace(/"/g, "");

    expect(Number(text("ICON_SETTLE_DURATION"))).toBe(ms("--duration-long-2"));
    expect(text("ICON_SETTLE_EASING")).toBe(base.get("--ease-spring"));
    expect(text("MOON_EXIT_EASING")).toBe(base.get("--ease-exit-in"));
    expect(Number(text("PHASE_ROW_EXIT_MS"))).toBe(
      Number(
        code
          .get("src/components/theme/theme-toggle.css")!
          .match(/--phase-row-exit-ms:\s*(\d+)/)![1],
      ),
    );
  });

  it("the /work filter's curves are their tokens", () => {
    expect(GLIDE_EASE).toBe(base.get("--ease-expo-out"));
    expect(EASE_OUT).toBe(base.get("--ease-exit-in"));
  });

  it("the spotlight's pool is as wide as its CSS", () => {
    const [, size] = code
      .get("src/components/home/frame-line-spotlight.css")!
      .match(/\.frame-spot-pool \{[^}]*?width:\s*(\d+)px/)!;

    expect(
      2 *
        Number(
          constant(
            "src/components/home/frame-line-spotlight.tsx",
            "POOL_RADIUS",
          ),
        ),
    ).toBe(Number(size));
  });

  it("the spotlight's falloff is its formula, and both pages' lines read it", () => {
    const stops = [
      ...base
        .get("--frame-spot-falloff")!
        .matchAll(/(?:rgb\(0 0 0 \/ ([\d.]+)\)|transparent) (\d+)%/g),
    ].map(([, alpha, at]) => [Number(at) / 100, Number(alpha ?? 0)]);

    expect(stops).toHaveLength(21);
    for (const [x, alpha] of stops) {
      const t = 1 - x;
      expect(alpha).toBeCloseTo(Math.exp(-3 * x * x) * t * t * (3 - 2 * t), 2);
    }

    // The rule on the home lines, and on a case study's hairlines.
    for (const [path, rule] of [
      ["src/components/home/frame-line-spotlight.css", ".frame-spot-pool"],
      ["src/components/work/reader.css", ".wd-projnav"],
    ]) {
      const masks = parseCss(read(path))
        .filter(({ selector }) => selector.includes(rule))
        .flatMap(({ body }) => body)
        .filter(([name, value]) => name === "mask-image" && value !== "none")
        .map(([, value]) => value);

      expect(masks).toHaveLength(1);
      expect(masks[0]).toContain("var(--frame-spot-falloff)");
    }
  });

  it("the edge blur's idle size is the same per frame as on :root", () => {
    const frames = homeFramesCss();

    expect(frames).toContain(
      `--edge-blur-height: max(0px, min(${base.get("--edge-blur-height")}, `,
    );
    expect(frames).toContain(
      `--edge-blur-max: calc(${base.get("--edge-blur-max")} * `,
    );
  });

  it("music mode's lengths are the shader's", () => {
    const { inDuration, outDuration, reducedDuration } = HORIZON_HOME_LISTENING;

    expect(ms("--horizon-listen-in")).toBe(inDuration * 1000);
    expect(ms("--horizon-listen-out")).toBe(outDuration * 1000);
    expect(ms("--horizon-listen-reduced")).toBe(reducedDuration * 1000);
  });

  it("the peek's curves are their tokens", () => {
    expect(PEEK_EASING).toBe(base.get("--ease-out-quint"));
    expect(TURN_EASING).toBe(base.get("--ease-calm"));
  });

  it("the annotations' clock is the editorial tokens'", () => {
    expect(ANNOTATION_FPS).toBe(Number(base.get("--fps-editorial")));
    expect(BOIL_EVERY_FRAMES).toBe(Number(base.get("--boil-interval-frames")));
  });
});
