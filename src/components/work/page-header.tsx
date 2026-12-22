import type { ReactNode } from "react";
import "./page-header.css";

/** One labelled fact in the header's meta row. */
export type PageMeta = {
  /** The cell's place on the grid from 768 (`.wd-cell-<name>`, reader.css). */
  name: string;
  label: string;
  /** An empty value leaves the cell out; the others close up. */
  value?: string | null;
};

/**
 * The page header every page shares: the title as the page's one h1, then an
 * optional row of facts. The trail above it is the shared `Breadcrumb` with
 * `titled`, which on a phone drops the current page because this title is it.
 *
 * Below 768 the look is owned here (page-header.css): one title style, the
 * facts in one row, one gap to the content. A page passes text, never a size.
 * From 768 each page places the same markup on the drawer grid itself.
 */
export function PageHeader({
  title,
  titleId,
  kicker,
  meta = [],
  hiddenFromMd = false,
  className = "",
  titleClassName = "",
}: {
  title: string;
  /** The panel's focus target and accessible name, when the page is one. */
  titleId?: string;
  /** A short label above the title (the 404's code). */
  kicker?: ReactNode;
  meta?: PageMeta[];
  /**
   * For a page whose desktop design shows no title (/play): the title is read
   * out but not drawn from 768.
   */
  hiddenFromMd?: boolean;
  className?: string;
  titleClassName?: string;
}) {
  const cells = meta.filter((cell) => cell.value?.trim());

  return (
    <header
      className={`wd-page-header ${className}`.trim()}
      data-hidden-from-md={hiddenFromMd || undefined}
    >
      {kicker ? <p className="wd-page-kicker">{kicker}</p> : null}
      <h1
        id={titleId}
        tabIndex={titleId ? -1 : undefined}
        dir="auto"
        className={`wd-page-title text-balance text-title-fluid font-semibold ${titleClassName}`.trim()}
      >
        {title}
      </h1>
      {cells.length > 0 ? (
        <dl className="wd-cells">
          {cells.map((cell) => (
            <div key={cell.name} className={`wd-cell wd-cell-${cell.name}`}>
              <dt className="wd-kicker">{cell.label}</dt>
              <dd className="wd-intro-subtitle" dir="auto">
                {cell.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </header>
  );
}
