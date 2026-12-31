import type { CSSProperties, ReactNode } from "react";
import { LINK_SWELL } from "./config";
import "./link-room.css";

/**
 * What a name's letters run to on average in Work Sans (em). It need not be exact: a
 * name a little wider takes the rest from the spaces on its line (solve-line.ts).
 */
const LETTER = 0.55;

/** How much wider a link is open than at rest (em of the paragraph). */
export function roomToOpen(text: string): number {
  const { size, tracking } = LINK_SWELL;
  const letters = Array.from(text).length;
  return letters * (LETTER * (size - 1) + tracking * size);
}

/**
 * Around a link, and the punctuation joined to it, that must always have the room to
 * open to its full size. Where the end of the line has too little, the link starts
 * the next line at rest already.
 *
 * It is the browser that breaks the line, from the first paint on, with nothing
 * measured: after the link comes an empty box as wide as the link will grow, on the
 * same line as the link whatever happens, and then one that takes the same width
 * back. So the line has to fit the room, and nothing is ever moved by it.
 */
export function LinkRoom({
  text,
  children,
}: {
  /** The link's own words, for how much they will grow. */
  text: string;
  children: ReactNode;
}) {
  const room = `${roomToOpen(text).toFixed(2)}em`;
  return (
    <span
      className="link-room"
      style={{ "--link-room": room } as CSSProperties}
    >
      <span className="link-room__line">
        {children}
        <span className="link-room__hold" aria-hidden="true" />
      </span>
      <span className="link-room__back" aria-hidden="true" />
    </span>
  );
}
