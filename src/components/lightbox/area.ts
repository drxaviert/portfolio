import type { Box } from "./pose";
import "./area.css";

type Size = { width: number; height: number };

/**
 * The room a lightbox has for its picture, for a script: the canvas has to fly a
 * WebGL plane to it. The stylesheet decides it (area.css); this reads it off an
 * element with the class `lightbox-area`, in screen px. Null while it is not laid
 * out.
 */
export function measureArea(element: Element | null): Box | null {
  const rect = element?.getBoundingClientRect();
  if (!rect || !(rect.width > 0 && rect.height > 0)) return null;
  const { left, top, width, height } = rect;
  return { left, top, width, height };
}

/**
 * The largest size a picture has in there, in its own proportions (to the whole
 * px): `lightbox-fit` in numbers. It stands in the middle of the room.
 */
export function fitArea(picture: Size, area: Size): Size {
  const scale = Math.min(
    area.width / picture.width,
    area.height / picture.height,
  );

  return {
    width: Math.max(1, Math.round(picture.width * scale)),
    height: Math.max(1, Math.round(picture.height * scale)),
  };
}
