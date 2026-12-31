import { describe, expect, it } from "vitest";
import { LINK_SWELL } from "./config";
import { closeWave, createWave, isShut, openWave, stepWave } from "./wave";

const EM = 16;
const SOFTNESS = LINK_SWELL.softness * EM;
const options = { ...LINK_SWELL, softness: SOFTNESS, em: EM };
const FRAME = 1 / 120;

/** Letters 9px wide, like a name of that length. */
const wave = (letters: number) =>
  createWave(Array.from({ length: letters }, (_, i) => i * 9 + 4.5));
const sizes = (w: ReturnType<typeof wave>) => w.letters.map((l) => l.position);
const run = (w: ReturnType<typeof wave>, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) stepWave(w, FRAME, options);
};
/** How long until nothing moves, and until every letter looks open. */
const timing = (letters: number, from: number) => {
  const w = wave(letters);
  openWave(w, from);
  let t = 0;
  let open = 0;
  while (stepWave(w, FRAME, options) && t < 5) {
    t += FRAME;
    if (!open && Math.min(...sizes(w)) > 0.95) open = t;
  }
  return { open, settled: t };
};

describe("the wave", () => {
  it("starts at the letter it is given and falls away to both sides", () => {
    const w = wave(15);
    openWave(w, 7);
    run(w, 0.08);
    const now = sizes(w);
    expect(now[7]).toBe(Math.max(...now));
    for (let i = 8; i < 15; i++) expect(now[i]).toBeLessThanOrEqual(now[i - 1]);
    for (let i = 6; i >= 0; i--) expect(now[i]).toBeLessThanOrEqual(now[i + 1]);
    expect(now[3]).toBeCloseTo(now[11], 6);
    expect(now[0]).toBeLessThan(0.05);
  });

  it("ends with every letter fully open, and stops", () => {
    const w = wave(15);
    openWave(w, 0);
    run(w, 2);
    expect(sizes(w).every((v) => v === 1)).toBe(true);
    expect(stepWave(w, FRAME, options)).toBe(false);
  });

  it("reads as one quick wave, long names not much slower", () => {
    const typical = timing(16, 8).open;
    const long = timing(19, 0).open;
    expect(typical).toBeGreaterThan(0.2);
    expect(typical).toBeLessThan(0.35);
    expect(long).toBeLessThan(0.45);
  });

  it("shuts from the far ends in, back to the letter it is given", () => {
    const w = wave(15);
    openWave(w, 0);
    run(w, 2);
    closeWave(w, 10, SOFTNESS);
    run(w, 0.15);
    const now = sizes(w);
    expect(now[10]).toBe(Math.max(...now));
    expect(now[0]).toBeLessThan(now[5]);
    expect(now[5]).toBeLessThan(now[10]);
    run(w, 2);
    expect(isShut(w)).toBe(true);
  });

  it("turns round anywhere without a jump, and goes on from there", () => {
    const w = wave(15);
    let last = sizes(w);
    const turns = [
      () => openWave(w, 3),
      () => closeWave(w, 12, SOFTNESS),
      () => openWave(w, 14),
      () => openWave(w, 0),
      () => closeWave(w, 0, SOFTNESS),
      () => openWave(w, 7),
    ];
    for (const wait of [0.02, 0.07, 0.13]) {
      for (const turn of turns) {
        turn();
        expect(sizes(w)).toEqual(last);
        for (let t = 0; t < wait; t += FRAME) {
          stepWave(w, FRAME, options);
          sizes(w).forEach((v, i) => {
            expect(Math.abs(v - last[i])).toBeLessThan(0.16);
            expect(v).toBeGreaterThanOrEqual(-0.01);
            expect(v).toBeLessThanOrEqual(1.05);
          });
          last = sizes(w);
        }
      }
    }
    run(w, 2);
    expect(sizes(w).every((v) => v === 1)).toBe(true);
  });

  it("does not shrink what is still big when it opens again", () => {
    const w = wave(15);
    openWave(w, 7);
    run(w, 2);
    closeWave(w, 0, SOFTNESS);
    run(w, 0.08);
    const before = sizes(w)[3];
    openWave(w, 14);
    // A letter on its way down coasts to a stop; it does not go on down.
    let least = 1;
    for (let t = 0; t < 1; t += FRAME) {
      stepWave(w, FRAME, options);
      least = Math.min(least, sizes(w)[3]);
    }
    expect(least).toBeGreaterThan(before - 0.2);
    expect(sizes(w)[3]).toBe(1);
  });
});
