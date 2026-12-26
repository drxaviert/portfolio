/**
 * Reads the site's motion tokens (globals.css and the component aliases on top
 * of them) from TypeScript, so a timing that a script plays has the stylesheet
 * as its one source: docs/design-system/motion-tokens.md, "Reading a token from
 * a script".
 *
 * Read on the user's action (a click), never per frame and never inside a
 * commit: `getComputedStyle` flushes pending style. Every reader returns null
 * when the token is missing (a detached element, a test DOM), and the caller
 * names its fallback.
 */
export type Bezier = [number, number, number, number];

/** The CSS keywords as the curves the spec gives them. */
const KEYWORDS: Readonly<Record<string, Bezier>> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

/** A CSS time ("300ms", "0.3s") in ms, or null when it is not one. */
export function parseMs(raw: string): number | null {
  const match = /^(\d*\.?\d+)(ms|s)$/.exec(raw.trim());
  if (!match) return null;

  return match[2] === "s" ? Number(match[1]) * 1000 : Number(match[1]);
}

/** A CSS easing keyword or `cubic-bezier(...)` as its control points, or null. */
export function parseEase(raw: string): Bezier | null {
  const value = raw.trim();
  if (Object.hasOwn(KEYWORDS, value)) return KEYWORDS[value];

  const points = /^cubic-bezier\(([^)]+)\)$/
    .exec(value)?.[1]
    .split(",")
    .map(Number);

  return points?.length === 4 && points.every(Number.isFinite)
    ? (points as Bezier)
    : null;
}

/** A token's resolved text on `element` (the root by default), "" when unset. */
export function readToken(name: string, element?: Element | null): string {
  if (typeof document === "undefined") return "";

  return getComputedStyle(element ?? document.documentElement)
    .getPropertyValue(name)
    .trim();
}

/** A CSS length ("12px", "0.75rem") in px, or null when it is neither. */
export function parsePx(raw: string, rem: number): number | null {
  const match = /^(\d*\.?\d+)(px|rem)$/.exec(raw.trim());
  if (!match) return null;

  return match[2] === "rem" ? Number(match[1]) * rem : Number(match[1]);
}

/** A length token in px at the browser's own font size, or null. */
export function readPx(name: string): number | null {
  if (typeof document === "undefined") return null;

  const { fontSize } = getComputedStyle(document.documentElement);
  return parsePx(readToken(name), parseFloat(fontSize) || 16);
}

/** A duration token in ms, or null. */
export function readMs(name: string, element?: Element | null): number | null {
  return parseMs(readToken(name, element));
}
