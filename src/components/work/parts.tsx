"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import type { WorkMeta } from "@/lib/work";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import { registerResizeStep } from "@/lib/resize-step";
import { useHoverThumb } from "./hover-thumb";
import { PageHeader } from "./page-header";
import { Ticker } from "./ticker";
import "./project-nav.css";

/**
 * The Margin layout's parts. The media slots live in `media-parts.tsx`, which
 * is a server component so a `media` id can be resolved before render.
 */

/**
 * The reader's one scroll container, in the overlay and on a direct load. It
 * lives here so the client-side ways back (`reader-rail.tsx`) can find the box
 * without importing the server-rendered reader.
 */
export const READER_SCROLL_ID = "wd-reader-scroll";

function jumpTo(id: string) {
  const target = document.getElementById(id);
  if (!target) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    block: "start",
    behavior: reduce ? "auto" : "smooth",
  });
  target.focus({ preventScroll: true });
}

/**
 * A case study's header: the shared page header with the study's three facts
 * (Type, Year, Client). Type sits at the start, Year and Client at the end
 * (project-nav.css). A fact a study does not have leaves its cell out and the
 * others close up.
 */
export function IntroBand({
  meta,
}: {
  meta: Partial<Pick<WorkMeta, "subtitle" | "role" | "year">> &
    Pick<WorkMeta, "title">;
}) {
  return (
    <PageHeader
      className="wd-intro wd-band"
      titleClassName="wd-intro-title wd-band-title"
      title={meta.title}
      meta={[
        { name: "role", label: "Type", value: meta.role },
        { name: "year", label: "Year", value: meta.year },
        { name: "client", label: "Client", value: meta.subtitle },
      ]}
    />
  );
}

export function FootnoteLink({ n }: { n: number }) {
  return (
    <sup className="wd-fnref">
      <a
        id={`fnref-${n}`}
        href={`#fn-${n}`}
        aria-label={`Footnote ${n}`}
        onClick={(event) => {
          event.preventDefault();
          jumpTo(`fn-${n}`);
        }}
      >
        {n}
      </a>
    </sup>
  );
}

function BackLink({ n }: { n: number }) {
  return (
    <a
      className="wd-backlink"
      href={`#fnref-${n}`}
      aria-label={`Back to reference ${n}`}
      onClick={(event) => {
        event.preventDefault();
        jumpTo(`fnref-${n}`);
      }}
    >
      Back
    </a>
  );
}

function MarginNote({ n, children }: { n: number; children: ReactNode }) {
  return (
    <aside
      id={`fn-${n}`}
      className="wd-margin-note"
      tabIndex={-1}
      aria-label={`Note ${n}`}
    >
      <span className="wd-note-num">{n}.</span> {children}
    </aside>
  );
}

/** `<Note n={1}>` in MDX: one note, parked in the margin from 1024px up. */
export function Note({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="wd-note">
      <MarginNote n={n}>{children}</MarginNote>
    </div>
  );
}

export function NoteBlock({
  n,
  note,
  children,
}: {
  n: number;
  note: string;
  children: ReactNode;
}) {
  return (
    <div className="wd-note-block">
      <p className="wd-p">
        {children} <FootnoteLink n={n} />
      </p>
      <MarginNote n={n}>
        {note} <BackLink n={n} />
      </MarginNote>
    </div>
  );
}

export function Footnotes({ notes }: { notes: string[] }) {
  return (
    <section className="wd-notes" aria-labelledby="wd-notes-title">
      <p className="wd-kicker" id="wd-notes-title">
        Notes
      </p>
      <ol>
        {notes.map((note, index) => (
          <li
            key={note}
            id={`fn-${index + 1}`}
            tabIndex={-1}
            aria-label={`Footnote ${index + 1}`}
          >
            <span className="wd-note-num">{index + 1}.</span> {note}{" "}
            <BackLink n={index + 1} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function BriefQuote({ children }: { children: ReactNode }) {
  return (
    <figure className="wd-brief">
      <figcaption className="wd-kicker">The brief, as we wrote it</figcaption>
      <pre>{children}</pre>
    </figure>
  );
}

export type DecisionRow = { step: string; decision: string };

export function DecisionTable({ rows }: { rows: DecisionRow[] }) {
  return (
    <figure className="wd-table-fig">
      <table className="wd-table">
        <caption className="wd-caption">What changed, and why.</caption>
        <thead>
          <tr>
            <th scope="col">Step</th>
            <th scope="col">What was decided</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.step}>
              <th scope="row">{row.step}</th>
              <td>{row.decision}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

const PROJECT_DIRECTION = {
  prev: { label: "Previous project" },
  next: { label: "Next project" },
} as const;

type ProjectDirection = keyof typeof PROJECT_DIRECTION;

/* A phone's names hold still, capped and faded (project-nav.css). */
const STILL_TITLES = "(max-width: 767.98px)";

/** One side of the project footer. Both sides share this markup; only the label differs. */
function ProjectLink({
  direction,
  work,
  index,
}: {
  direction: ProjectDirection;
  work: WorkMeta;
  /** Its place in the footer's hover thumbnail. */
  index: number;
}) {
  const { label } = PROJECT_DIRECTION[direction];
  // A plain push: the drawer stays and its content cross-fades to the other
  // study (drawer-shell.tsx). Back returns to this one.
  return (
    <section
      className={`wd-projlink wd-projlink-${direction}`}
      aria-label={label}
      data-work-index={index}
    >
      <p className="wd-kicker">
        {/* A mouse's way to click the label's own text; keyboard and
            assistive tech have the one link below. */}
        <Link
          href={`/work/${work.slug}`}
          {...DRAWER_NAV}
          className="wd-projlink-hit"
          tabIndex={-1}
          aria-hidden="true"
        >
          {label}
        </Link>
      </p>
      <Link
        href={`/work/${work.slug}`}
        {...DRAWER_NAV}
        className="wd-projlink-link"
        aria-label={`${label}: ${work.title}`}
      >
        {/* One line; past its share of the row it ticks (ticker.tsx), and on
            a phone it fades instead. */}
        <Ticker
          as="span"
          text={work.title}
          part="wd-projlink"
          className="wd-projlink-title"
          restsOffScreen
          stillWhen={STILL_TITLES}
        />
      </Link>
    </section>
  );
}

/**
 * What CSS cannot know about a footer side, in the box's own px: the label's
 * one-line width, its floor when the two sides split the row, and how much of
 * the box the text leaves empty. A wrapped title's box is as wide as its
 * share, not its widest line; project-nav.css insets the underline and focus
 * ring by that much. It also says whether a phone's name is within the slack
 * of its cap (`--wd-projlink-whole`), and so shows in full. The rects are painted px (--fit zoom), so they are scaled
 * back.
 */
function measureSide(side: HTMLElement) {
  const range = document.createRange();
  const painted = side.getBoundingClientRect().width;
  if (typeof range.getClientRects !== "function" || !painted) return null;

  const scale = painted / side.offsetWidth;
  const widestLine = (selector: string) => {
    const text = side.querySelector(selector);
    if (!text) return 0;
    range.selectNodeContents(text);
    return Math.max(0, ...Array.from(range.getClientRects(), (r) => r.width));
  };
  const label = widestLine(".wd-kicker");
  const title = side.querySelector(".wd-projlink-title");
  const name = widestLine(".wd-projlink-text");
  // A clipped name is only as wide as its box.
  const shown = Math.min(name, title?.getBoundingClientRect().width || name);
  const widest = Math.max(label, shown);
  const whole = title
    ? parseFloat(
        getComputedStyle(title).getPropertyValue("--wd-projlink-whole"),
      )
    : NaN;

  return {
    whole: name / scale <= whole,
    min: Math.ceil(label / scale),
    empty: widest
      ? Math.max(0, Math.floor((painted - widest) / scale))
      : 0,
  };
}

/**
 * The footer under a study: Previous on the left, Next on the right, under one
 * hairline, titles only.
 *
 * With a mouse, hovering a side shows that study's picture beside the cursor:
 * the /work rows' own thumbnail (hover-thumb.tsx). A keyboard focus parks it
 * above the link.
 */
export function ProjectNav({ prev, next }: { prev: WorkMeta; next: WorkMeta }) {
  const navRef = useRef<HTMLElement | null>(null);
  const works = useMemo(() => [prev, next], [prev, next]);
  const { hostProps, thumb } = useHoverThumb({
    works,
    hostRef: navRef,
    scrollSelector: `#${READER_SCROLL_ID}`,
    park: "above",
  });

  useEffect(() => {
    const sides = Array.from(
      navRef.current?.querySelectorAll<HTMLElement>(".wd-projlink") ?? [],
    );
    const step = registerResizeStep({
      // The names too: a capped one changes width without its side.
      targets: sides.flatMap((side) => [
        side,
        ...side.querySelectorAll<HTMLElement>(".wd-projlink-text:first-child"),
      ]),
      read: () => sides.map(measureSide),
      write(measures) {
        sides.forEach((side, i) => {
          const measure = measures[i];
          if (!measure) return;
          side.toggleAttribute("data-whole", measure.whole);
          side.style.setProperty("--wd-projlink-min", `${measure.min}px`);
          side.style.setProperty("--wd-projlink-empty", `${measure.empty}px`);
        });
      },
    });

    step.runInitial();

    return () => step.destroy();
  }, [works]);

  return (
    <nav
      className="wd-projnav"
      aria-label="More projects"
      ref={navRef}
      {...hostProps}
    >
      <ProjectLink direction="prev" work={prev} index={0} />
      <ProjectLink direction="next" work={next} index={1} />
      {thumb}
    </nav>
  );
}
