/**
 * Chooses line breaks and per-line spacing for one paragraph, scoring the whole
 * paragraph at once. Pure: widths go in, breaks come out.
 *
 * For each candidate target width (the column down to 86% of it) a dynamic
 * programme finds the breaks whose lines, after a small spacing nudge, sit
 * closest to that target. The best candidate wins. No line is ever allowed past
 * the column less `safety`.
 */

export type Word = {
  text: string;
  /** Advance width without any added spacing. */
  width: number;
  /** Characters, each of which takes the line's tracking. */
  chars: number;
  /** Width of the space after this word. */
  space: number;
  /** Room its line must keep free after it (link-swell/link-room.tsx). */
  hold?: number;
};

export type Limits = {
  /** Largest tracking either way, in em. */
  tracking: number;
  /** Largest word-spacing change either way, as a share of the space. */
  wordSpacing: number;
  /** Width kept free of the column, for measuring error. */
  safety: number;
};

export type Line = {
  /** Index of the line's last word, inclusive. */
  end: number;
  /** em */
  tracking: number;
  /** em */
  wordSpacing: number;
  /** Width after the adjustment. */
  width: number;
};

export const DEFAULT_LIMITS: Limits = {
  tracking: 0.01,
  wordSpacing: 0.05,
  safety: 1,
};

const WEAK_END = new Set(
  "a an and as at by for from in my of on or so the to".split(" "),
);

/* Costs are in units of (share of the column) squared: a line 5% off the
   target costs 0.0025. */
const LINE_COST = 0.03;
const SPACING_COST = 0.0002;
const NARROW_COST = 0.5;

/** How bad it is to end a line after `words[i]`. */
function breakPenalty(words: Word[], i: number): number {
  const text = words[i].text.toLowerCase();
  // A lone "a" or "I" left at the end of a line.
  if (/^[\p{L}]$/u.test(text)) return 0.01;
  if (WEAK_END.has(text)) return 0.0015;
  // The first word of a sentence, cut off from the rest of it.
  if (i > 0 && /[.!?]$/.test(words[i - 1].text) && !/[.!?,]$/.test(text))
    return 0.001;
  return 0;
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** Lines a plain first-fit browser would use. */
function greedyCount(words: Word[], column: number): number {
  let count = 1;
  let x = -1;
  for (let i = 0; i < words.length; i++) {
    const next =
      x < 0 ? words[i].width : x + words[i - 1].space + words[i].width;
    if (x >= 0 && next + (words[i].hold ?? 0) > column) {
      count++;
      x = words[i].width;
    } else x = next;
  }
  return count;
}

/** `null` when there is nothing to do or no legal setting exists. */
export function breakLines(
  words: Word[],
  column: number,
  fontSize: number,
  limits: Limits = DEFAULT_LIMITS,
): Line[] | null {
  const n = words.length;
  const max = column - limits.safety;
  if (!n || words.some((w) => w.width > max)) return null;
  const greedy = greedyCount(words, column);
  if (greedy < 2) return null;

  let best: { cost: number; lines: Line[] } | null = null;

  for (let target = max; target >= column * 0.86; target -= 2) {
    // cost[j] / from[j]: best way to set the first j words.
    const cost = new Array<number>(n + 1).fill(Infinity);
    const count = new Array<number>(n + 1).fill(0);
    const from = new Array<number>(n + 1).fill(0);
    const line = new Array<Line>(n + 1);
    cost[0] = 0;

    for (let j = 1; j <= n; j++) {
      const last = j === n;
      let natural = 0;
      let spaces = 0;
      let chars = 0;
      // How far a word on this line reaches with the room it holds.
      let held = 0;
      for (let i = j - 1; i >= 0; i--) {
        natural += words[i].width;
        chars += words[i].chars;
        if (i < j - 1) {
          natural += words[i].space;
          spaces += words[i].space;
          chars += 1;
        }
        const step = words[i].width + (i < j - 1 ? words[i].space : 0);
        const { hold } = words[i];
        held = Math.max(held && held + step, hold ? words[i].width + hold : 0);
        const track = chars * fontSize * limits.tracking;
        const range = track + spaces * limits.wordSpacing;
        // Longer lines only get longer as i falls.
        if (natural - range > max || (held && held + range > max)) break;
        if (cost[i] === Infinity) continue;

        // The last line is only ever tightened, and only to make it fit.
        const aim = last ? Math.min(natural, max) : Math.min(target, max);
        const ratio = range ? clamp((aim - natural) / range, -1, 1) : 0;
        const width = natural + ratio * range;

        let c = LINE_COST + SPACING_COST * ratio * ratio;
        if (last) {
          const share = width / target;
          if (share < 0.5) c += 0.5 * (0.5 - share) ** 2;
          if (i === j - 1 && n > 1) c += 0.02;
        } else {
          c += ((width - target) / column) ** 2 + breakPenalty(words, j - 1);
        }

        if (cost[i] + c < cost[j]) {
          cost[j] = cost[i] + c;
          count[j] = count[i] + 1;
          from[j] = i;
          line[j] = {
            end: j - 1,
            tracking: ratio * limits.tracking,
            wordSpacing:
              j - i > 1
                ? (ratio * limits.wordSpacing * spaces) / (j - i - 1) / fontSize
                : 0,
            width,
          };
        }
      }
    }

    if (cost[n] === Infinity || count[n] > greedy) continue;
    const total = cost[n] + NARROW_COST * (1 - target / column) ** 2;
    if (best && total >= best.cost) continue;
    const lines: Line[] = [];
    for (let j = n; j > 0; j = from[j]) lines.unshift(line[j]);
    best = { cost: total, lines };
  }

  return best?.lines ?? null;
}
