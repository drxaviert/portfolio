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

describe("the phone's 4:5 portrait crop", () => {
  it("keeps every face, its circle and its label in the frame", () => {
    const photo = getMedia("beautyplus-20260923102451269-save-a01b9d7d40");
    const height = PHOTO_WIDTH * (5 / 4);
    const top = (PHOTO_HEIGHT - height) * ((photo.focal?.y ?? 50) / 100);

    for (const face of FAMILY_FACES) {
      const { cy, ry } = face.face;
      expect(labelAnchor(face).y - LABEL_SIZE, face.id).toBeGreaterThan(top);
      expect(cy + ry * CIRCLE_REACH, face.id).toBeLessThan(top + height);
    }
  });
});
