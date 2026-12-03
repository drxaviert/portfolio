"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { WorkMeta } from "@/lib/work";

/**
 * The Margin layout's parts. The media slots live in `media-parts.tsx`, which
 * is a server component so a `media` id can be resolved before render.
 */

export const READER_TITLE_ID = "wd-study-title";

/**
 * The reader's one scroll container, in the overlay and on a direct load. It
 * lives beside the title id so the client-side ways back (`reader-rail.tsx`)
 * can find the box without importing the server-rendered reader.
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

export function Intro({
  meta,
  titleId = READER_TITLE_ID,
}: {
  meta: Pick<WorkMeta, "title" | "subtitle" | "role" | "year">;
  titleId?: string;
}) {
  return (
    <header className="wd-intro">
      <h1
        id={titleId}
        tabIndex={-1}
        dir="auto"
        className="wd-intro-title text-balance text-title-fluid font-semibold"
      >
        {meta.title}
      </h1>
      <p className="wd-intro-subtitle" dir="auto">
        {meta.subtitle}
      </p>
      <p className="wd-intro-meta" dir="auto">
        <span className="wd-intro-role">{meta.role}</span>
        {meta.year ? (
          <>
            <span className="wd-intro-dot"> · </span>
            <span className="wd-intro-year">{meta.year}</span>
          </>
        ) : null}
      </p>
    </header>
  );
}

/**
 * A case study's header: the title, then the meta as labelled cells under one
 * hairline (Type, Year, Client). The cells are named by `labels`, which the
 * About page overrides, since its "Type" and "Client" would read oddly. A
 * study with no year leaves its cell out and the others keep their columns.
 */
export function IntroBand({
  meta,
  titleId = READER_TITLE_ID,
  labels = { role: "Type", subtitle: "Client" },
}: {
  meta: Pick<WorkMeta, "title" | "subtitle" | "role" | "year">;
  titleId?: string;
  /** Visible names of the `role` cell and the `subtitle` cell. */
  labels?: { role: string; subtitle: string };
}) {
  return (
    <header className="wd-intro wd-band">
      <h1
        id={titleId}
        tabIndex={-1}
        dir="auto"
        className="wd-intro-title text-balance text-title-fluid font-semibold wd-band-title"
      >
        {meta.title}
      </h1>
      <dl className="wd-cells">
        <div className="wd-cell wd-cell-role">
          <dt className="wd-kicker">{labels.role}</dt>
          <dd className="wd-intro-subtitle" dir="auto">
            {meta.role}
          </dd>
        </div>
        {meta.year ? (
          <div className="wd-cell wd-cell-year">
            <dt className="wd-kicker">Year</dt>
            <dd className="wd-intro-subtitle" dir="auto">
              {meta.year}
            </dd>
          </div>
        ) : null}
        <div className="wd-cell wd-cell-type">
          <dt className="wd-kicker">{labels.subtitle}</dt>
          <dd className="wd-intro-subtitle" dir="auto">
            {meta.subtitle}
          </dd>
        </div>
      </dl>
    </header>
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
  prev: { label: "Previous project", path: "M16.5 10h-13M9 4.5L3.5 10 9 15.5" },
  next: { label: "Next project", path: "M3.5 10h13M11 4.5l5.5 5.5-5.5 5.5" },
} as const;

type ProjectDirection = keyof typeof PROJECT_DIRECTION;

/** One side of the project footer. Both sides share this markup; only the arrow and the label differ. */
function ProjectLink({
  direction,
  work,
}: {
  direction: ProjectDirection;
  work: WorkMeta;
}) {
  const { label, path } = PROJECT_DIRECTION[direction];
  const titleId = `wd-${direction}link-title`;
  // A plain push: the drawer stays and its content cross-fades to the other
  // study (drawer-shell.tsx). Back returns to this one.
  return (
    <section
      className={`wd-projlink wd-projlink-${direction}`}
      aria-labelledby={titleId}
    >
      <p className="wd-kicker" id={titleId}>
        {label}
      </p>
      <Link
        href={`/work/${work.slug}`}
        className="wd-projlink-link"
        aria-label={`${label}: ${work.title}`}
      >
        <span className="wd-projlink-title">{work.title}</span>
        {/* Drawn, not typed: Work Sans does have U+2192, but Google's three
            subsets (latin, latin-ext, vietnamese) all omit it, so the text
            glyph fell back to Arial. 1.25em matches the 13x11px ink the glyph
            would have had at 16px, and centres on the line box like it did. */}
        <span className="wd-projlink-arrow" aria-hidden="true">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            focusable="false"
          >
            <path d={path} />
          </svg>
        </span>
      </Link>
    </section>
  );
}

/** The footer under a study: Previous on the left, Next on the right, under one hairline. */
export function ProjectNav({ prev, next }: { prev: WorkMeta; next: WorkMeta }) {
  return (
    <nav className="wd-projnav" aria-label="More projects">
      <ProjectLink direction="prev" work={prev} />
      <ProjectLink direction="next" work={next} />
    </nav>
  );
}
