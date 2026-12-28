/**
 * The /design-system page's content. One module drives both the rendered page
 * and each section's Copy button, so the two cannot drift. Token names, classes
 * and prose live here; resolved values are read live from the stage by the
 * page and passed to `sectionMarkdown` through a resolver.
 */

export type Block =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "code"; text: string }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "pairs"; rows: { avoid: string; prefer: string; why: string }[] };

export type SectionId =
  | "intent"
  | "layers"
  | "color"
  | "type"
  | "space"
  | "radius"
  | "motion"
  | "lightbox"
  | "rubric";

export type Resolver = (token: string) => string;

export type TokenTable = {
  head: string[];
  rows: (resolve: Resolver) => string[][];
};

export type DocSection = {
  id: SectionId;
  title: string;
  blocks: Block[];
  /** The live-token table; its markdown carries the values resolved at copy time. */
  tokens?: TokenTable;
};

export const PHASES = ["dawn", "day", "dusk", "night"] as const;

export type ColorRole = { token: string; cls: string; use: string };

export const COLOR_GROUPS: { label: string; roles: ColorRole[] }[] = [
  {
    label: "Surfaces",
    roles: [
      { token: "--surface", cls: "bg-surface", use: "Page and card ground" },
      { token: "--surface-dim", cls: "bg-surface-dim", use: "Recessed ground" },
      {
        token: "--surface-bright",
        cls: "bg-surface-bright",
        use: "Raised ground",
      },
      {
        token: "--surface-container-low",
        cls: "bg-surface-container-low",
        use: "Inset panels",
      },
      {
        token: "--surface-container",
        cls: "bg-surface-container",
        use: "Default container",
      },
      {
        token: "--surface-container-high",
        cls: "bg-surface-container-high",
        use: "Raised container",
      },
      {
        token: "--surface-container-highest",
        cls: "bg-surface-container-highest",
        use: "Top of the stack",
      },
    ],
  },
  {
    label: "Content and edges",
    roles: [
      { token: "--on-surface", cls: "bg-on-surface", use: "Primary text" },
      {
        token: "--on-surface-variant",
        cls: "bg-on-surface-variant",
        use: "Secondary text",
      },
      { token: "--outline", cls: "bg-outline", use: "Strong dividers" },
      {
        token: "--outline-variant",
        cls: "bg-outline-variant",
        use: "Quiet dividers",
      },
    ],
  },
  {
    label: "Accents",
    roles: [
      {
        token: "--primary",
        cls: "bg-primary",
        use: "Phase accent, focus ring",
      },
      { token: "--on-primary", cls: "bg-on-primary", use: "Text on primary" },
      { token: "--secondary", cls: "bg-secondary", use: "Second accent" },
      {
        token: "--toggle-track",
        cls: "bg-toggle-track",
        use: "Theme toggle track",
      },
      {
        token: "--toggle-selected",
        cls: "bg-toggle-selected",
        use: "Theme toggle selection",
      },
    ],
  },
  {
    label: "Component roles",
    roles: [
      {
        token: "--annotation",
        cls: "bg-(--annotation)",
        use: "Family-photo annotation ink",
      },
      { token: "--frame-line", cls: "bg-frame-line", use: "Home hairlines" },
      {
        token: "--media-edge",
        cls: "bg-(--media-edge)",
        use: "Inset ring on a picture",
      },
      {
        token: "--nav-hover-fill",
        cls: "bg-(--nav-hover-fill)",
        use: "Hover pill, at 55%",
      },
      {
        token: "--slider-track",
        cls: "bg-(--slider-track)",
        use: "Empty part of a slider",
      },
      {
        token: "--on-orb",
        cls: "bg-on-orb",
        use: "Face and glyphs on the orb",
      },
      { token: "--scrim", cls: "bg-(--scrim)", use: "Behind the drawer" },
    ],
  },
  {
    label: "Tracker ramp",
    roles: [
      { token: "--tracker-0", cls: "bg-tracker-0", use: "Tracker level 0" },
      { token: "--tracker-1", cls: "bg-tracker-1", use: "Tracker level 1" },
      { token: "--tracker-2", cls: "bg-tracker-2", use: "Tracker level 2" },
      { token: "--tracker-3", cls: "bg-tracker-3", use: "Tracker level 3" },
      { token: "--tracker-4", cls: "bg-tracker-4", use: "Tracker level 4" },
    ],
  },
];

export const COLOR_ROLES = COLOR_GROUPS.flatMap((g) => g.roles);

export type TypeStep = { token: string; cls: string };

// Class names are written out in full so Tailwind's scanner emits them.
export const TYPE_STEPS: TypeStep[] = [
  { token: "--text-xs", cls: "text-xs" },
  { token: "--text-xs-plus", cls: "text-xs-plus" },
  { token: "--text-sm", cls: "text-sm" },
  { token: "--text-base", cls: "text-base" },
  { token: "--text-body", cls: "text-body" },
  { token: "--text-lg", cls: "text-lg" },
  { token: "--text-xl", cls: "text-xl" },
  { token: "--text-2xl", cls: "text-2xl" },
  { token: "--text-3xl", cls: "text-3xl" },
  { token: "--text-4xl", cls: "text-4xl" },
  { token: "--text-title-xs", cls: "text-title-xs" },
  { token: "--text-title-sm", cls: "text-title-sm" },
  { token: "--text-title", cls: "text-title" },
];

export const LEADINGS = [
  { token: "--leading-prose", cls: "leading-prose" },
  { token: "--leading-display", cls: "leading-display" },
  { token: "--leading-display-sm", cls: "leading-display-sm" },
  { token: "--leading-caption", cls: "leading-caption" },
];

export const SPACE_STEPS = [1, 2, 3, 4, 6, 8, 12, 16];

export const RADII = [
  { token: "--radius-xs", cls: "rounded-xs" },
  { token: "--radius-sm", cls: "rounded-sm" },
  { token: "--radius-md", cls: "rounded-md" },
  { token: "--radius-lg", cls: "rounded-lg" },
];

/** `tokens` is what the demo runs on; `example` names the real thing, with its own tokens where they differ. */
export const MOTION_JOBS = [
  {
    id: "feedback",
    job: "Feedback",
    says: "I heard you.",
    tokens: "--duration-short-3 / --ease-decelerate",
    example: "nav hover, segment press",
  },
  {
    id: "continuity",
    job: "Continuity",
    says: "Same thing, now somewhere else.",
    tokens: "--duration-medium-5 / --ease-emphasized-decelerate",
    example:
      "the drawer: opens in `--duration-long-4` on this curve, closes in `--duration-medium-5` on `--ease-default`",
  },
  {
    id: "attention",
    job: "Attention",
    says: "Look here, once.",
    tokens: "--duration-long-1 / --ease-emphasized-standard",
    example: "frame-line spotlight: `--duration-short-4` on this curve",
  },
  {
    id: "ambient",
    job: "Ambient",
    says: "The world is alive.",
    tokens: "--duration-ambient-1 / --ease-standard",
    example: "horizon breathe (16s)",
  },
] as const;

/** A selection. motion-tokens.md has the whole scale. */
export const MOTION_TOKENS = [
  "--duration-short-3",
  "--duration-medium-5",
  "--duration-long-1",
  "--duration-long-2",
  "--duration-ambient-1",
  "--duration-ambient-2",
  "--ease-decelerate",
  "--ease-accelerate",
  "--ease-standard",
  "--ease-emphasized-decelerate",
  "--ease-emphasized-standard",
  "--ease-calm",
];

/** Converts a resolved rem or px length to px; empty when it is neither. */
export function toPx(value: string, rootPx = 16): string {
  const v = value.trim();
  const n = parseFloat(v);
  if (Number.isNaN(n)) return "";
  if (v.endsWith("rem")) return `${Math.round(n * rootPx * 100) / 100}px`;
  if (v.endsWith("px")) return `${n}px`;
  return "";
}

/**
 * Reads a token's used value off an element: its length in px, or its colour.
 */
export type Probe = {
  length: (token: string) => string;
  color: (token: string) => string;
};

/**
 * What to show for a token. An unregistered custom property reads back as the
 * text it was given, so a plain value ("0.875rem", "#0d0d0d") is itself, and a
 * formula is shown as what it comes to: the drawer layer redeclares --text-xs
 * as calc(0.75rem / var(--fit)) (globals.css, the 12px label floor), and some
 * colours are a color-mix().
 */
export function shownValue(token: string, raw: string, probe: Probe): string {
  const text = raw.trim();

  if (text.startsWith("color-mix(")) return probe.color(token) || text;
  if (!/^(?:calc|min|max|clamp)\(/.test(text)) return text;

  const px = parseFloat(probe.length(token));
  return Number.isNaN(px) ? text : `${Math.round(px * 100) / 100}px`;
}

export const SECTIONS: DocSection[] = [
  {
    id: "intent",
    title: "Intent",
    blocks: [
      {
        kind: "p",
        text: "We build this site from tokens in `src/app/globals.css` and `src/lib/theme.ts`. These notes record what the code does today and the rules for changing it. Where this page and the code disagree, the code wins and the page is a bug.",
      },
      {
        kind: "list",
        items: [
          "Phases are axes, not themes. Dawn, day, dusk and night remap the same roles.",
          "Components do not branch on phase. If one needs `if (night)`, a role is missing.",
          "Roles over values. We name what a thing is for, not what it looks like.",
          "Motion has four jobs: feedback, continuity, attention, ambient. No job, no animation.",
          "Cards use shadows, not strokes. One ring in `--shadow-card` is the edge.",
          "Document, do not snap. We record the values the code runs, even when they are not tidy.",
          "The window is always being dragged. Layouts hold at every width.",
        ],
      },
    ],
  },
  {
    id: "layers",
    title: "Layers",
    blocks: [
      {
        kind: "p",
        text: "Colour resolves through four layers. Each layer only reads the one before it.",
      },
      {
        kind: "code",
        text: [
          "--palette-<hue>-<step>      primitives: raw hex / rgba. Read by phase blocks only.",
          "        |",
          "        v",
          "phase blocks                dawn | day | dusk | night. Each sets the same roles.",
          "--surface  --on-surface  --primary  --outline-variant  --shadow-card ...",
          "        |",
          "        v",
          "--color-<role>              Tailwind bridge. bg-surface, text-on-surface-variant.",
          "        |",
          "        v",
          "component recipe            class list or CSS. Reads roles. Never reads the phase.",
        ].join("\n"),
      },
      {
        kind: "table",
        head: ["Layer", "Tokens", "Who may read it"],
        rows: [
          ["Primitive", "`--palette-<hue>-<step>`", "phase blocks only"],
          [
            "Role",
            "`--surface`, `--on-surface`, `--primary`",
            "the Tailwind bridge, CSS that needs a raw var",
          ],
          [
            "Bridge",
            "`--color-<role>` in `@theme inline`",
            "Tailwind utilities",
          ],
          ["Recipe", "a component’s classes or CSS", "nothing reads it"],
        ],
      },
      {
        kind: "p",
        text: "Type, radius, spacing and motion have the same shape on a smaller scale: a token scale in `@theme` or `:root`, a utility or `var()` that reads it, and a component that uses the utility.",
      },
    ],
  },
  {
    id: "color",
    title: "Color & phases",
    blocks: [
      {
        kind: "p",
        text: "Colour answers one question: what role does this surface or text play? Day, dawn and dusk share the neutral surfaces and differ in `--primary`, `--secondary` and the horizon. Night remaps surfaces and text to the dark end. Use the phase preview to watch the values change.",
      },
      {
        kind: "pairs",
        rows: [
          {
            avoid: "`bg-[#f7f7f7]`",
            prefer: "`bg-surface-container-low`",
            why: "A role survives every phase; a hex does not.",
          },
          {
            avoid: "`if (phase === 'night')` in a component",
            prefer: "add a role, set it per phase",
            why: "Components never branch on phase.",
          },
          {
            avoid: "`border` on a card",
            prefer: "`shadow-card`",
            why: "The ring is the edge; strokes double it.",
          },
        ],
      },
    ],
    tokens: {
      head: ["Role", "Tailwind class", "Resolved"],
      rows: (r) =>
        COLOR_ROLES.map((c) => [`\`${c.token}\``, `\`${c.cls}\``, r(c.token)]),
    },
  },
  {
    id: "type",
    title: "Type",
    blocks: [
      {
        kind: "p",
        text: "One family (Work Sans), a short size scale and three weights. Hierarchy comes from size and weight alone, so a page stays calm when colours change. Nothing readable is below 12px.",
      },
      {
        kind: "p",
        text: "Body copy is `text-body` on every page, and a page title is `text-title-fluid`. The two smallest steps are divided by the fit inside a scaled surface, this drawer included, so they paint at 12 and 13px or a little over; the value shown is the one here.",
      },
      {
        kind: "table",
        head: ["Weight", "Class", "Use"],
        rows: [
          ["400", "`font-normal`", "Body text"],
          ["500", "`font-medium`", "Labels, controls"],
          ["600", "`font-semibold`", "Titles, section heads"],
        ],
      },
      {
        kind: "pairs",
        rows: [
          {
            avoid: "`text-[13px]`",
            prefer: "`text-xs-plus`",
            why: "Every size is a named step.",
          },
          {
            avoid: "`font-bold` (700)",
            prefer: "`font-semibold`",
            why: "The family ships three weights in use.",
          },
          {
            avoid: "`leading-[22px]`",
            prefer: "a `--leading-*` token or a unitless value",
            why: "Unitless leading scales with the size.",
          },
        ],
      },
    ],
    tokens: {
      head: ["Step", "Tailwind class", "Resolved", "px"],
      rows: (r) =>
        TYPE_STEPS.map((s) => [
          `\`${s.token}\``,
          `\`${s.cls}\``,
          r(s.token),
          toPx(r(s.token)),
        ]).concat(
          LEADINGS.map((l) => [
            `\`${l.token}\``,
            `\`${l.cls}\``,
            r(l.token),
            "",
          ]),
        ),
    },
  },
  {
    id: "space",
    title: "Space & layout",
    blocks: [
      {
        kind: "p",
        text: "`--spacing: 0.25rem` is Tailwind’s 4px step, so `gap-3` is 12px and `p-8` is 32px. Compositions are built once at a reference size and scaled. Reading pages flow and clamp.",
      },
      {
        kind: "table",
        head: ["Kind of page", "Strategy", "Mechanism"],
        rows: [
          [
            "Composition",
            "Fixed geometry scaled to fit",
            "`--fit`: `max(--fit-min, min(1, 100vw / 1440, 100dvh / 910))`",
          ],
          [
            "Reading page",
            "Fluid",
            "`clamp()` widths and Tailwind breakpoints",
          ],
          [
            "Fixed overlay",
            "Anchored to a named layer",
            "the z-index order in the layout docs",
          ],
        ],
      },
      {
        kind: "pairs",
        rows: [
          {
            avoid: "`mt-[13px]`",
            prefer: "`mt-3` or `mt-4`",
            why: "One 4px step keeps rhythm.",
          },
          {
            avoid: "a layout that only works at 390, 700, 1000, 1440",
            prefer: "`clamp()` and `--fit`",
            why: "The window is always being dragged.",
          },
        ],
      },
    ],
    tokens: {
      head: ["Step", "Tailwind", "Resolved"],
      rows: (r) =>
        SPACE_STEPS.map((n) => {
          const px = (parseFloat(toPx(r("--spacing"))) || 0) * n;
          return [`${n}`, `\`p-${n}\` \`gap-${n}\``, `${px}px`];
        }),
    },
  },
  {
    id: "radius",
    title: "Radius & surfaces",
    blocks: [
      {
        kind: "p",
        text: "Depth comes from one shadow ring and a short radius scale, not from strokes. A card is a rounded rectangle with a ring; the ring is its edge. Borders divide inside a surface. An outline is for focus.",
      },
      {
        kind: "table",
        head: ["Thing", "Edge", "Radius"],
        rows: [
          [
            "Card, menu, reader panel",
            "`shadow-card` ring, no border",
            "`--radius-lg`",
          ],
          ["Nav item, menu row, tooltip", "none", "`--radius-md`"],
          [
            "Divider inside a surface",
            "`1px solid var(--outline-variant)`",
            "none",
          ],
          [
            "Focused control",
            "`var(--focus-ring-w) solid var(--primary)`, offset 2px",
            "its own",
          ],
          [
            "Forced-colours mode",
            "`1px solid CanvasText` replaces the ring",
            "unchanged",
          ],
        ],
      },
      {
        kind: "pairs",
        rows: [
          {
            avoid: "`border border-gray-200` on a card",
            prefer: "`shadow-card`",
            why: "One ring token covers every phase.",
          },
          {
            avoid: "`rounded-[10px]`",
            prefer: "`rounded-lg` or `rounded-md`",
            why: "Four radius steps cover the site.",
          },
        ],
      },
    ],
    tokens: {
      head: ["Radius", "Tailwind class", "Resolved"],
      rows: (r) =>
        RADII.map((x) => [`\`${x.token}\``, `\`${x.cls}\``, r(x.token)]),
    },
  },
  {
    id: "motion",
    title: "Motion",
    blocks: [
      {
        kind: "p",
        text: "Motion is feedback, not decoration. Every animation has a job, and the job decides its curve, its duration and whether it may exist. If we cannot name the job, we do not animate.",
      },
      {
        kind: "p",
        text: "The demos and the token list are a selection; `docs/design-system/motion-tokens.md` has the whole scale. One thing sits outside the four jobs: the family-photo annotations on About, drawn on a 12fps clock (`ANNOTATION_FPS` in `annotation-timeline.ts`), an editorial exception nothing new takes.",
      },
      {
        kind: "table",
        head: ["Job", "Tells the visitor", "The demo runs on", "On the site"],
        rows: MOTION_JOBS.map((j) => [
          j.job,
          j.says,
          `\`${j.tokens}\``,
          j.example,
        ]),
      },
      {
        kind: "p",
        text: "Ambient has four rules:",
      },
      {
        kind: "list",
        items: [
          "It runs at least `--duration-ambient-1` (16s) per cycle.",
          "It never blocks input or moves anything a visitor must read or click.",
          "It is paused or static under `prefers-reduced-motion`.",
          "A view has at most one ambient layer.",
        ],
      },
      {
        kind: "pairs",
        rows: [
          {
            avoid: "`transition: all`",
            prefer: "name the property",
            why: "`all` animates things we did not mean to.",
          },
          {
            avoid: "a copied `cubic-bezier(...)`",
            prefer: "an `--ease-*` token",
            why: "Curves are chosen by job, once.",
          },
          {
            avoid: "no reduced-motion branch",
            prefer: "keep the state change, drop the travel",
            why: "The change still has to read.",
          },
        ],
      },
    ],
    tokens: {
      head: ["Token", "Resolved"],
      rows: (r) => MOTION_TOKENS.map((t) => [`\`${t}\``, r(t)]),
    },
  },
  {
    id: "lightbox",
    title: "Lightbox switch",
    blocks: [
      {
        kind: "p",
        text: "One switch steps between the items of every lightbox: the case-study lightbox, the Work Playground's viewer and this example. One frame glides from the old picture's size to the new one's while the two crossfade inside it, each in its own proportions. Open a picture, then use the arrow keys or the dots.",
      },
      {
        kind: "list",
        items: [
          "The circles stay round: no picture is ever stretched, and none shows outside the frame.",
          "Press quickly, or turn back halfway. A step goes on from the frame on screen, and never queues.",
          "Two pictures of one size (the last two) only crossfade.",
          "Under `prefers-reduced-motion` the frame does not move: a short crossfade where the pictures stand.",
        ],
      },
      {
        kind: "code",
        text: `const { pages, pageProps, reset, turn } = useLightboxSwitch({
  open, rootRef, trackRef, closingRef,
  pictureAt: (index) => items[index],
});

<dialog ref={rootRef} data-lightbox-switch="">
  <div ref={trackRef}>
    {pages.map((page) => (
      <div key={page.id} className="page" {...pageProps(page)}>
        <div className="frame" data-switch-frame="">…</div>
      </div>
    ))}
  </div>
</dialog>`,
      },
      {
        kind: "table",
        head: ["What moves", "Token", "Value"],
        rows: [
          ["The frame", "`--lightbox-step`", "`--duration-medium-5`"],
          ["Its curve", "`--lightbox-step-ease`", "`--ease-default`"],
          ["The crossfade", "`--lightbox-step-fade`", "`--duration-short-6`"],
          ["Its curve", "`--lightbox-step-fade-ease`", "`--ease-step-quick`"],
        ],
      },
      {
        kind: "pairs",
        rows: [
          {
            avoid: "a crossfade or a slide of its own in a lightbox",
            prefer: "`useLightboxSwitch`",
            why: "One feel, and one place to fix it.",
          },
          {
            avoid: "`transform` and `clip-path` as keyframes",
            prefer: "one clock, both written in one frame",
            why: "Chrome shows an animated clip frames late, so the picture leaves its frame.",
          },
        ],
      },
      {
        kind: "p",
        text: "How to adopt it, what interrupts what and the known limits: `docs/design-system/lightbox-switch.md`.",
      },
    ],
  },
  {
    id: "rubric",
    title: "Craft rubric",
    blocks: [
      {
        kind: "p",
        text: 'A reviewer scores seven criteria from 1 to 3 and writes the evidence beside each score, once per branch, after approval and before the PR. Passing means no 1. A 2 passes; its gap becomes a follow-up. Evidence cites a class, token or value, never "feels balanced".',
      },
      {
        kind: "table",
        head: ["Criterion", "A 3 looks like", "Evidence example"],
        rows: [
          [
            "Hierarchy",
            "Size, weight and surface step down in order; removing colour keeps the order",
            "`text-title-fluid` / `font-semibold`; body `text-body`; meta `text-xs text-on-surface-variant`",
          ],
          [
            "Rhythm and spacing",
            "One gap per level, derived from tokens",
            "rows `py-3`, groups `gap-8`",
          ],
          [
            "Type",
            "Tokens throughout, unitless leading, balanced wrapping",
            "`text-body` reading copy at `leading-prose`",
          ],
          [
            "Colour and phase",
            "Roles only, checked in all four phases, `shadow-card` for edges",
            "`bg-surface-container` + `text-on-surface`",
          ],
          [
            "Motion job-fit",
            "Job named, tokens used, exit shorter than entrance",
            "feedback: `--duration-short-3` + `--ease-decelerate`",
          ],
          [
            "States and a11y",
            "All states, focus ring with offset, 44px coarse hit area",
            "`outline: var(--focus-ring-w) solid var(--primary)` offset 2px",
          ],
          [
            "Responsive resize",
            "Compositions scale by `--fit`, reading pages clamp, no jump through a drag",
            "checked by dragging 1440 to 390",
          ],
        ],
      },
    ],
  },
];

function mdTable(head: string[], rows: string[][]): string {
  const line = (cells: string[]) =>
    `| ${cells.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join(
    "\n",
  );
}

function renderBlock(b: Block): string {
  switch (b.kind) {
    case "p":
      return b.text;
    case "list":
      return b.items.map((i) => `- ${i}`).join("\n");
    case "code":
      return "```text\n" + b.text + "\n```";
    case "table":
      return mdTable(b.head, b.rows);
    case "pairs":
      return mdTable(
        ["Avoid", "Prefer", "Why"],
        b.rows.map((r) => [r.avoid, r.prefer, r.why]),
      );
  }
}

/** The section as markdown. Token values come from `resolve` at copy time. */
export function sectionMarkdown(
  section: DocSection,
  resolve: Resolver,
): string {
  const parts = [`## ${section.title}`, ...section.blocks.map(renderBlock)];
  if (section.tokens) {
    parts.push(mdTable(section.tokens.head, section.tokens.rows(resolve)));
  }
  return parts.join("\n\n") + "\n";
}

/** Every token the specimens read, so one pass resolves them all. */
export const TOKEN_NAMES: string[] = (() => {
  const names = new Set<string>(["--spacing", "--shadow-card", "--primary"]);
  for (const section of SECTIONS) {
    section.tokens?.rows((t) => {
      names.add(t);
      return "";
    });
  }
  return [...names];
})();
