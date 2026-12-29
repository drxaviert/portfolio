"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { INDEX_SCROLL_ID } from "@/components/work/work-index-ids";
import {
  COLOR_GROUPS,
  LEADINGS,
  MOTION_JOBS,
  MOTION_TOKENS,
  PHASES,
  RADII,
  SECTIONS,
  SPACE_STEPS,
  TOKEN_NAMES,
  TYPE_STEPS,
  sectionMarkdown,
  shownValue,
  toPx,
} from "@/lib/design-system-content";
import type { Block, DocSection, SectionId } from "@/lib/design-system-content";
import { PHASE_STARTS } from "@/lib/theme";
import type { Phase } from "@/lib/theme";
import { LightboxDemo } from "./lightbox-demo";
import "./design-system.css";

type Preview = "site" | Phase;
type Values = Record<string, string>;

const PHASE_HOURS: Record<Phase, string> = {
  dawn: `${PHASE_STARTS.dawn}–${PHASE_STARTS.day}`,
  day: `${PHASE_STARTS.day}–${PHASE_STARTS.dusk}`,
  dusk: `${PHASE_STARTS.dusk}–${PHASE_STARTS.night}`,
  night: `${PHASE_STARTS.night}–${PHASE_STARTS.dawn}`,
};

/** Renders `code` spans in a prose string. */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="ds-code">
            {part}
          </code>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="ds-table">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j} data-label={head[j]}>
                <Inline text={cell} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "p":
      return (
        <p className="max-w-prose text-body text-on-surface-variant text-pretty">
          <Inline text={block.text} />
        </p>
      );
    case "list":
      return (
        <ul className="max-w-prose list-disc space-y-2 pl-5 text-body text-on-surface-variant marker:text-outline">
          {block.items.map((item) => (
            <li key={item}>
              <Inline text={item} />
            </li>
          ))}
        </ul>
      );
    case "code":
      return (
        <pre className="ds-pre">
          <code>{block.text}</code>
        </pre>
      );
    case "table":
      return <Table head={block.head} rows={block.rows} />;
    case "pairs":
      return (
        <Table
          head={["Avoid", "Prefer", "Why"]}
          rows={block.rows.map((r) => [r.avoid, r.prefer, r.why])}
        />
      );
  }
}

function Sub({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-3 text-sm font-medium text-on-surface">{children}</h3>
  );
}

function Value({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-xs-plus tabular-nums text-on-surface-variant [overflow-wrap:anywhere]">
      {children}
    </span>
  );
}

function CopyButton({
  getMarkdown,
  label,
}: {
  getMarkdown: () => string;
  label: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(getMarkdown());
    } catch {
      next = "failed";
    }
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label} as markdown`}
      className="ds-focus ds-hit ds-demo-press relative inline-flex min-h-9 shrink-0 items-center rounded-md bg-surface-container px-3 text-xs-plus font-medium text-on-surface shadow-card"
    >
      <span aria-live="polite">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy failed"
            : "Copy markdown"}
      </span>
    </button>
  );
}

/* ---------------------------------------------------------------- specimens */

function ColorSpecimen({ values }: { values: Values }) {
  return (
    <div className="space-y-8">
      {COLOR_GROUPS.map((group) => (
        <div key={group.label}>
          <Sub>{group.label}</Sub>
          <div className="ds-swatches">
            {group.roles.map((role) => (
              <div key={role.token} className="min-w-0">
                <div
                  className={`h-14 rounded-md shadow-card ${role.cls}`}
                  aria-hidden="true"
                />
                <p className="mt-2 font-mono text-xs-plus text-on-surface [overflow-wrap:anywhere]">
                  {role.token}
                </p>
                <p className="font-mono text-xs text-on-surface-variant [overflow-wrap:anywhere]">
                  {role.cls}
                </p>
                <p data-token-value={role.token}>
                  <Value>{values[role.token] ?? ""}</Value>
                </p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TypeSpecimen({ values }: { values: Values }) {
  return (
    <div className="divide-y divide-outline-variant rounded-lg bg-surface-container-low px-4 shadow-card">
      {TYPE_STEPS.map((step) => {
        const value = values[step.token] ?? "";
        const px = toPx(value);
        return (
          <div
            key={step.token}
            className="grid items-baseline gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]"
          >
            <p className="font-mono text-xs-plus text-on-surface-variant [overflow-wrap:anywhere]">
              {step.cls}{" "}
              <Value>
                {value} {px && px !== value && `· ${px}`}
              </Value>
            </p>
            <p
              className={`${step.cls} min-w-0 text-on-surface [overflow-wrap:anywhere]`}
            >
              Work Sans carries the hierarchy
            </p>
          </div>
        );
      })}
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        {LEADINGS.map((leading) => (
          <p
            key={leading.token}
            className="font-mono text-xs-plus text-on-surface-variant [overflow-wrap:anywhere]"
          >
            {leading.cls} <Value>{values[leading.token] ?? ""}</Value>
          </p>
        ))}
      </div>
      <div className="grid gap-4 py-4 sm:grid-cols-3">
        <p className="font-normal text-on-surface">font-normal 400</p>
        <p className="font-medium text-on-surface">font-medium 500</p>
        <p className="font-semibold text-on-surface">font-semibold 600</p>
      </div>
    </div>
  );
}

function SpaceSpecimen({ values }: { values: Values }) {
  const unit = parseFloat(toPx(values["--spacing"] ?? "")) || 0;
  return (
    <div className="space-y-2">
      {SPACE_STEPS.map((n) => (
        <div
          key={n}
          className="grid min-h-8 items-center gap-x-4 sm:grid-cols-[6rem_5rem_minmax(0,1fr)]"
        >
          <span className="font-mono text-xs-plus text-on-surface">
            p-{n} gap-{n}
          </span>
          <Value>{unit ? `${n * unit}px` : ""}</Value>
          <span
            className="h-3 max-w-full rounded-xs bg-primary"
            style={{ width: `calc(var(--spacing) * ${n})` }}
            aria-hidden="true"
          />
        </div>
      ))}
      <p className="pt-3 text-body text-on-surface-variant md:text-sm">
        This page is the reading kind: the column clamps to the window and the
        TOC rail width is a <code className="ds-code">clamp()</code>, so it
        holds while you drag.
      </p>
    </div>
  );
}

function RadiusSpecimen({ values }: { values: Values }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,7rem),1fr))]">
        {RADII.map((r) => (
          <div key={r.token}>
            <div
              className={`h-20 bg-surface-container-high shadow-card ${r.cls}`}
              aria-hidden="true"
            />
            <p className="mt-2 font-mono text-xs-plus text-on-surface">
              {r.cls}
            </p>
            <Value>{values[r.token] ?? ""}</Value>
          </div>
        ))}
      </div>
      <div className="rounded-lg bg-surface-container-low p-4 shadow-card">
        <p className="text-sm font-medium text-on-surface">shadow-card</p>
        <p className="mt-1 line-clamp-3 font-mono text-xs text-on-surface-variant [overflow-wrap:anywhere]">
          {values["--shadow-card"] ?? ""}
        </p>
        <p className="mt-2 text-sm text-on-surface-variant">
          No border, solid fill. The ring is the edge.
        </p>
      </div>
    </div>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

const demoButton =
  "ds-focus ds-hit ds-demo-press relative inline-flex min-h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary";

function MotionSpecimen({ values }: { values: Values }) {
  const reduced = useReducedMotion();
  const [moved, setMoved] = useState(false);
  const [pings, setPings] = useState(0);

  return (
    <div className="space-y-6">
      <p
        className="max-w-prose text-body text-on-surface-variant md:text-sm"
        role="status"
      >
        {reduced
          ? "Reduced motion is on: demos are frozen. The state change still lands."
          : "Reduced motion is off. Turn it on in your OS and the demos freeze."}
      </p>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
        {MOTION_JOBS.map((job) => (
          <div
            key={job.id}
            className="flex min-w-0 flex-col gap-4 rounded-lg bg-surface-container-low p-4 shadow-card"
          >
            <div>
              <p className="text-sm font-medium text-on-surface">{job.job}</p>
              <p className="text-sm text-on-surface-variant">{job.says}</p>
            </div>

            <div className="flex min-h-20 flex-1 items-center">
              {job.id === "feedback" && (
                <button type="button" className={demoButton}>
                  Press me
                </button>
              )}
              {job.id === "continuity" && (
                <div className="flex w-full flex-col gap-3">
                  <div
                    className="ds-demo-track"
                    data-on={moved}
                    aria-hidden="true"
                  >
                    <div className="ds-demo-chip h-8 rounded-md bg-primary" />
                  </div>
                  <button
                    type="button"
                    className={`${demoButton} self-start`}
                    aria-pressed={moved}
                    onClick={() => setMoved((m) => !m)}
                  >
                    Move
                  </button>
                </div>
              )}
              {job.id === "attention" && (
                <div className="relative rounded-md">
                  <button
                    type="button"
                    className={demoButton}
                    onClick={() => setPings((p) => p + 1)}
                  >
                    Look here
                  </button>
                  {pings > 0 && (
                    <span
                      key={pings}
                      className="ds-demo-ring"
                      aria-hidden="true"
                    />
                  )}
                </div>
              )}
              {job.id === "ambient" && (
                <div
                  className="ds-demo-ambient h-20 w-full rounded-md bg-surface"
                  aria-hidden="true"
                />
              )}
            </div>

            <p className="font-mono text-xs text-on-surface-variant [overflow-wrap:anywhere]">
              {job.tokens}
            </p>
          </div>
        ))}
      </div>

      <div>
        <Sub>Tokens</Sub>
        <dl className="grid gap-x-8 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
          {MOTION_TOKENS.map((token) => (
            <div
              key={token}
              className="flex items-baseline justify-between gap-4 border-b border-outline-variant py-2"
            >
              <dt className="min-w-0 font-mono text-xs-plus text-on-surface [overflow-wrap:anywhere]">
                {token}
              </dt>
              <dd className="text-right">
                <Value>{values[token] ?? ""}</Value>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function LayersSpecimen({ values }: { values: Values }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-container-low p-4 shadow-card">
      <span
        className="h-10 w-10 shrink-0 rounded-md bg-primary shadow-card"
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="font-mono text-xs-plus text-on-surface [overflow-wrap:anywhere]">
          bg-primary → --color-primary → --primary
        </p>
        <p>
          <Value>resolves now to {values["--primary"] ?? ""}</Value>
        </p>
      </div>
    </div>
  );
}

function Specimen({ id, values }: { id: SectionId; values: Values }) {
  switch (id) {
    case "layers":
      return <LayersSpecimen values={values} />;
    case "color":
      return <ColorSpecimen values={values} />;
    case "type":
      return <TypeSpecimen values={values} />;
    case "space":
      return <SpaceSpecimen values={values} />;
    case "radius":
      return <RadiusSpecimen values={values} />;
    case "motion":
      return <MotionSpecimen values={values} />;
    case "lightbox":
      return <LightboxDemo />;
    default:
      return null;
  }
}

/* --------------------------------------------------------------------- page */

function PhaseControl({
  preview,
  onChange,
}: {
  preview: Preview;
  onChange: (next: Preview) => void;
}) {
  const options: { value: Preview; label: string; hours?: string }[] = [
    { value: "site", label: "Site" },
    ...PHASES.map((p) => ({
      value: p,
      label: p[0].toUpperCase() + p.slice(1),
      hours: PHASE_HOURS[p],
    })),
  ];

  return (
    <div className="flex flex-wrap items-start gap-x-8 gap-y-4 rounded-lg bg-surface-container-low p-4 shadow-card">
      <div className="ds-phases min-w-0">
        <p
          id="ds-phase-label"
          className="mb-2 text-sm font-medium text-on-surface"
        >
          Preview phase
        </p>
        <div
          role="radiogroup"
          aria-labelledby="ds-phase-label"
          className="flex flex-wrap gap-1"
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={preview === o.value}
              onClick={() => onChange(o.value)}
              className={`ds-focus ds-hit relative min-h-11 rounded-md px-3 text-sm font-medium transition-colors [transition-duration:var(--duration-short-3)] ${
                preview === o.value
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container text-on-surface"
              }`}
            >
              {o.label}
              {o.hours && (
                <span
                  className={`ml-1.5 text-xs tabular-nums ${preview === o.value ? "" : "opacity-70"}`}
                >
                  {o.hours}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-on-surface">Site theme</p>
        <ThemeToggle />
      </div>
    </div>
  );
}

export function DesignSystemDoc() {
  const [preview, setPreview] = useState<Preview>("site");
  const [siteTick, setSiteTick] = useState(0);
  const [values, setValues] = useState<Values>({});
  const [active, setActive] = useState<SectionId>("intent");
  const stageRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);

  const read = useCallback((): Values => {
    const el = stageRef.current;
    const probe = probeRef.current;
    if (!el || !probe) return {};
    const raw = getComputedStyle(el);
    const used = getComputedStyle(probe);
    const out: Values = {};
    for (const name of TOKEN_NAMES)
      out[name] = shownValue(name, raw.getPropertyValue(name), {
        length: (token) => {
          probe.style.fontSize = `var(${token})`;
          return used.fontSize;
        },
        color: (token) => {
          probe.style.backgroundColor = `var(${token})`;
          return used.backgroundColor;
        },
      });
    probe.removeAttribute("style");
    return out;
  }, []);

  // The site's own phase changes (clock, toggle) re-resolve the specimens.
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setSiteTick((t) => t + 1));
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-phase", "data-mode"],
    });
    return () => observer.disconnect();
  }, []);

  // The lengths divided by the fit follow a window drag.
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setSiteTick((t) => t + 1);
      });
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    // Reading resolved styles needs the DOM, so it cannot be derived in render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValues(read());
  }, [preview, siteTick, read]);

  // The last section whose top has passed the nav; the final one at the end.
  useEffect(() => {
    const root = document.getElementById(INDEX_SCROLL_ID);
    if (!root) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.3;
      const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
      let current = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(`ds-${s.id}`);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
      }
      setActive(atEnd ? SECTIONS[SECTIONS.length - 1].id : current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      root.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const jump = (id: SectionId) => (event: React.MouseEvent) => {
    event.preventDefault();
    const el = document.getElementById(`ds-${id}`);
    if (!el) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    el.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  };

  const markdown = (section: DocSection) => () => {
    const live = read();
    return sectionMarkdown(section, (t) => live[t] ?? "");
  };

  return (
    <div className="ds-layout">
      <nav className="ds-toc" aria-label="On this page" data-lenis-prevent>
        <ul className="ds-toc-list">
          {SECTIONS.map((s) => (
            <li key={s.id} className="shrink-0">
              <a
                href={`#ds-${s.id}`}
                onClick={jump(s.id)}
                aria-current={active === s.id ? "location" : undefined}
                className="ds-toc-link ds-focus"
              >
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="ds-main space-y-10">
        <PhaseControl preview={preview} onChange={setPreview} />

        <div
          ref={stageRef}
          data-phase={preview === "site" ? undefined : preview}
          className={`rounded-lg ${
            preview === "site"
              ? ""
              : "bg-surface p-4 text-on-surface shadow-card sm:p-6"
          }`}
        >
          {/* Tokens are read off this in the stage, so they are the preview's. */}
          <span ref={probeRef} hidden />
          {SECTIONS.map((section, index) => (
            <section
              key={section.id}
              id={`ds-${section.id}`}
              aria-labelledby={`ds-${section.id}-title`}
              className={`scroll-mt-[calc(var(--nav-top-clear)+4.5rem)] ds-rail:scroll-mt-[calc(var(--nav-top-clear)+1.5rem)] ${
                index === 0 ? "" : "mt-14 border-t border-outline-variant pt-10"
              }`}
            >
              <header className="mb-6 flex items-center justify-between gap-4">
                <h2
                  id={`ds-${section.id}-title`}
                  tabIndex={-1}
                  className="text-2xl font-semibold text-on-surface outline-none"
                >
                  {section.title}
                </h2>
                <CopyButton
                  getMarkdown={markdown(section)}
                  label={section.title}
                />
              </header>

              <div className="space-y-8">
                <BlockView block={section.blocks[0]} />
                <Specimen id={section.id} values={values} />
                {section.blocks.slice(1).map((block, i) => (
                  <BlockView key={i} block={block} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
