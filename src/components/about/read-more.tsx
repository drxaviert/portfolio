"use client";

import {
  Children,
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import "./read-more.css";
import {
  ToggleContent,
  VariantSwitcher,
  useToggleVariant,
} from "./read-more-variants";

/**
 * A disclosure for the long version of a piece of copy. The arrow button
 * toggles a grid-rows height transition; the body mounts on first open (so the
 * p5 sketch inside never measures a zero-height box) and stays mounted after.
 * Each block inside staggers in on the reader's entrance (fade, 10px rise,
 * defocus) and back out in reverse; they are CSS transitions, so a click
 * mid-flight reverses from wherever the blocks are.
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
  const [revealed, setRevealed] = useState(false);
  const [settled, setSettled] = useState(false);
  const id = useId();
  const [variant, setVariant] = useToggleVariant();
  const [underline, setUnderline] = useState<"in" | "out">();
  const items = Children.toArray(children);

  // The blocks mount hidden and only then flip, two frames later, so the first
  // open has a closed style to transition from.
  useEffect(() => {
    if (!open || !mounted) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setRevealed(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [open, mounted]);

  return (
    <div
      className="read-more"
      data-variant={variant}
      data-open={open ? "" : undefined}
      data-revealed={revealed ? "" : undefined}
      data-settled={settled ? "" : undefined}
    >
      <button
        type="button"
        className="read-more__toggle"
        aria-expanded={open}
        aria-controls={id}
        onPointerEnter={() => setUnderline("in")}
        onPointerLeave={() => setUnderline("out")}
        onClick={() => {
          setMounted(true);
          if (open) setRevealed(false);
          setSettled(false);
          setOpen((o) => !o);
        }}
      >
        <ToggleContent
          variant={variant}
          open={open}
          label={label}
          underline={underline}
        />
      </button>
      <div
        id={id}
        className="read-more__panel"
        inert={!open}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && open) setSettled(true);
        }}
      >
        <div className="read-more__inner">
          {mounted ? (
            <div className="read-more__body">
              {items.map((child, i) => (
                <div
                  key={i}
                  className="read-more__item"
                  style={{ "--i": i, "--n": items.length } as CSSProperties}
                >
                  {child}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <VariantSwitcher variant={variant} onChange={setVariant} />
    </div>
  );
}
