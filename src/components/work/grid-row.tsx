import type { ReactNode } from "react";
import "./drawer-grid.css";

/**
 * One row of the drawer pages' shared grid (drawer-grid.css): a small muted
 * label in the left meta cell, the content in the middle, optional meta
 * right-aligned on the right. The same three columns as the /work list.
 */
export function GridRow({
  label,
  aside,
  children,
  className,
}: {
  label?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={["wd-grid-row", className].filter(Boolean).join(" ")}>
      {label ? <div className="wd-grid-meta">{label}</div> : null}
      <div className="wd-grid-main">{children}</div>
      {aside ? <div className="wd-grid-aside">{aside}</div> : null}
    </section>
  );
}
