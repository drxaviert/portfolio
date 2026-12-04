"use client";

/*
 * PROTOTYPE (pf-wsz): four toggle animations for Dat to compare at
 * /about?toggle=a|b|c|d. Variant "a" is the shipped markup (styles live in
 * read-more.css). Once one is picked, delete this file, read-more-variants.css,
 * the `variant` plumbing in read-more.tsx, and the losers' CSS.
 */
import { useEffect, useState, type CSSProperties } from "react";
import "./read-more-variants.css";

export const TOGGLE_VARIANTS = ["a", "b", "c", "d"] as const;
export type ToggleVariant = (typeof TOGGLE_VARIANTS)[number];

export function useToggleVariant(): [ToggleVariant, (v: ToggleVariant) => void] {
  const [variant, setVariant] = useState<ToggleVariant>("a");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("toggle");
    if (q && (TOGGLE_VARIANTS as readonly string[]).includes(q)) {
      // Prototype: read the query once after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVariant(q as ToggleVariant);
    }
  }, []);
  const set = (v: ToggleVariant) => {
    setVariant(v);
    const url = new URL(window.location.href);
    url.searchParams.set("toggle", v);
    window.history.replaceState(null, "", url);
  };
  return [variant, set];
}

export function VariantSwitcher({
  variant,
  onChange,
}: {
  variant: ToggleVariant;
  onChange: (v: ToggleVariant) => void;
}) {
  if (process.env.NODE_ENV === "production") return null;
  return (
    <div className="rmv-switcher" role="group" aria-label="Toggle prototype">
      {TOGGLE_VARIANTS.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === variant}
          onClick={() => onChange(v)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

const Chevron = ({ className }: { className: string }) => (
  <svg
    className={className}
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
);

const Plus = () => (
  <svg
    className="rmv-plus"
    aria-hidden="true"
    viewBox="0 0 16 16"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
  >
    <path d="M3 8h10M8 3v10" />
  </svg>
);

function Letters({ text }: { text: string }) {
  const chars = Array.from(text);
  return (
    <>
      {chars.map((ch, i) => (
        <span
          key={i}
          className="rmv-ch"
          style={{ "--i": i, "--n": chars.length } as CSSProperties}
        >
          {ch}
        </span>
      ))}
    </>
  );
}

/** The label + icon inside the toggle button, per variant. */
export function ToggleContent({
  variant,
  open,
  label,
  underline,
}: {
  variant: ToggleVariant;
  open: boolean;
  label: string;
  underline: "in" | "out" | undefined;
}) {
  if (variant === "a") {
    return (
      <>
        <span className="read-more__labels">
          <span className="read-more__label" aria-hidden={open || undefined}>
            {label}
          </span>
          <span className="read-more__label" aria-hidden={!open || undefined}>
            Show less
          </span>
        </span>
        <Chevron className="read-more__arrow" />
      </>
    );
  }
  const texts = [label, "Show less"];
  return (
    <>
      <span className="rmv-labels" data-v={variant} data-ul={underline}>
        {texts.map((t, i) => (
          <span
            key={i}
            className="rmv-label"
            aria-hidden={i === (open ? 0 : 1) || undefined}
          >
            <span className="rmv-text">
              {variant === "c" ? <Letters text={t} /> : t}
            </span>
          </span>
        ))}
      </span>
      {variant === "d" ? <Plus /> : <Chevron className="rmv-chevron" />}
    </>
  );
}
