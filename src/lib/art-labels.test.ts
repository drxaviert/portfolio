import { describe, expect, it } from "vitest";
import artLabels from "@/data/art-labels.json";

type LabelEntry = {
  label: string | null;
  source: string;
  wikipedia?: string;
};

const entries = Object.entries(artLabels.labels as Record<string, LabelEntry>);
const marked = /[#*_[\]`>]/;

function words(label: string): string[] {
  return label.trim().split(/\s+/);
}

describe("art label data", () => {
  it("is versioned and keyed by sorted numeric object ids", () => {
    expect(artLabels.version).toBe(1);

    const keys = entries.map(([id]) => id);

    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((id) => /^\d+$/.test(id))).toBe(true);

    const sorted = [...keys].sort((a, b) => Number(a) - Number(b));

    expect(keys).toEqual(sorted);
  });

  it("has at least one authored label and one honest null", () => {
    expect(entries.some(([, entry]) => entry.label)).toBe(true);
    expect(entries.some(([, entry]) => entry.label === null)).toBe(true);
  });

  it("keeps every non-null label plain, unmarked and 20-90 words", () => {
    for (const [id, entry] of entries) {
      if (entry.label === null) continue;

      expect(typeof entry.label, id).toBe("string");

      const text = entry.label.trim();
      const count = words(text).length;

      expect(text.length, id).toBeGreaterThan(0);
      expect(count, id).toBeGreaterThanOrEqual(20);
      expect(count, id).toBeLessThanOrEqual(90);
      expect(text, id).not.toMatch(/\b(undefined|null)\b/i);
      expect(text, id).not.toMatch(marked);
      expect(text, id).not.toMatch(/\s{2,}/);
    }
  });

  it("keeps source and wikipedia metadata consistent", () => {
    for (const [id, entry] of entries) {
      expect(["met", "met+wikipedia"], id).toContain(entry.source);

      if (entry.wikipedia !== undefined) {
        expect(entry.source, id).toBe("met+wikipedia");
        expect(entry.wikipedia, id).toMatch(
          /^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/,
        );
      }

      if (entry.label === null) {
        expect(entry.source, id).toBe("met");
        expect(entry.wikipedia, id).toBeUndefined();
      }
    }
  });
});
