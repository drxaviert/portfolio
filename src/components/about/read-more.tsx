"use client";

import { useId, useState, type ReactNode } from "react";
import "./read-more.css";

/**
 * A disclosure for the long version of a piece of copy. The arrow button
 * toggles a grid-rows height transition; the body mounts on first open (so the
 * p5 sketch inside never measures a zero-height box) and stays mounted after.
 */
export function ReadMore({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const id = useId();

  return (
    <div className="read-more" data-open={open ? "" : undefined}>
      <button
        type="button"
        className="read-more__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setMounted(true);
          setOpen((o) => !o);
        }}
      >
        <span>{open ? "Show less" : label}</span>
        <svg
          className="read-more__arrow"
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      <div id={id} className="read-more__panel" inert={!open}>
        <div className="read-more__inner">
          {mounted ? <div className="read-more__body">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}
