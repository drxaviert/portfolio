import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getMedia } from "@/lib/media";
import {
  CIRCLE_REACH,
  FAMILY_FACES,
  labelAnchor,
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
} from "./family-faces";

/** The label's font size in image px (family-photo-annotations.css). */
const LABEL_SIZE = 150;

const travel = Number(
  readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8").match(
    /--parallax-travel: ([\d.]+);/,
  )![1],
);

describe("the phone's 4:5 portrait crop", () => {
  // The photo covers the parallax layer, which is taller than the frame by the
  // travel and slides inside it (parallax.css). Still is the frame alone.
  it.each([
    ["still", 0, 0],
    ["at the start of the drift", travel, -1],
    ["at the end of the drift", travel, 0],
  ])(
    "keeps every face, its circle and its label in the frame, %s",
    (_name, extra, slide) => {
      const photo = getMedia("beautyplus-20260923102451269-save-a01b9d7d40");
      const height = PHOTO_WIDTH * (5 / 4);
      const layer = height * (1 + extra);
      const crop = (PHOTO_HEIGHT - layer) * ((photo.focal?.y ?? 50) / 100);
      const top = crop - slide * extra * height;

      expect(layer).toBeLessThanOrEqual(PHOTO_HEIGHT);

      for (const face of FAMILY_FACES) {
        const { cy, ry } = face.face;
        expect(labelAnchor(face).y - LABEL_SIZE, face.id).toBeGreaterThan(top);
        expect(cy + ry * CIRCLE_REACH, face.id).toBeLessThan(top + height);
      }
    },
  );
});
