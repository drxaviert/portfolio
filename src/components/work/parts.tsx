"use client";

import Link from "next/link";
import { useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { MediaThumb } from "@/components/media/media-thumb";
import { rowStill } from "@/lib/thumb-phase";
import type { WorkMeta } from "@/lib/work";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import { useHoverThumb } from "./hover-thumb";
import { PageHeader } from "./page-header";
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
 * (Type, Year, Client). A fact a study does not have leaves its cell out: on a
 * phone the others close up, from 768 they keep their columns.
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
  prev: "Previous",
  next: "Next",
} as const;

type ProjectDirection = keyof typeof PROJECT_DIRECTION;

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
  const label = PROJECT_DIRECTION[direction];
  const titleId = `wd-${direction}link-title`;
  // A plain push: the drawer stays and its content cross-fades to the other
  // study (drawer-shell.tsx). Back returns to this one.
  return (
    <section
      className={`wd-projlink wd-projlink-${direction}`}
      aria-labelledby={titleId}
      data-work-index={index}
    >
      <p className="wd-kicker" id={titleId}>
        {label}
        {/* A phone's column is too narrow for both words (project-nav.css). */}
        <span className="wd-projlink-noun"> project</span>
      </p>
      <Link
        href={`/work/${work.slug}`}
        {...DRAWER_NAV}
        className="wd-projlink-link"
        aria-label={`${label} project: ${work.title}`}
      >
        <span className="wd-projlink-title">{work.title}</span>
      </Link>
    </section>
  );
}

/**
 * The footer under a study: Previous on the left, Next on the right, under one
 * hairline. On a phone the next study's still sits centred between them
 * (project-nav.css). It is a second way into the Next link, for a finger only:
 * the keyboard and assistive technology already have the named link.
 *
 * With a mouse, hovering a side shows that study's picture beside the cursor:
 * the /work rows' own thumbnail (hover-thumb.tsx). A keyboard focus parks it
 * above the link.
 */
export function ProjectNav({ prev, next }: { prev: WorkMeta; next: WorkMeta }) {
  const still = rowStill(next);
  const navRef = useRef<HTMLElement | null>(null);
  const works = useMemo(() => [prev, next], [prev, next]);
  const { hostProps, thumb } = useHoverThumb({
    works,
    hostRef: navRef,
    scrollSelector: `#${READER_SCROLL_ID}`,
    park: "above",
  });

  return (
    <nav
      className="wd-projnav"
      aria-label="More projects"
      ref={navRef}
      {...hostProps}
    >
      <ProjectLink direction="prev" work={prev} index={0} />
      {still ? (
        <Link
          href={`/work/${next.slug}`}
          {...DRAWER_NAV}
          className="wd-projnav-still"
          tabIndex={-1}
          aria-hidden="true"
        >
          <MediaThumb still={still} />
        </Link>
      ) : null}
      <ProjectLink direction="next" work={next} index={1} />
      {thumb}
    </nav>
  );
}
