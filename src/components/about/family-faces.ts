/**
 * Where each face sits in the family photo, in image pixels (the photo is
 * 1706x2559, and the overlay SVG uses the same viewBox, so everything stays
 * locked to the faces at any rendered width). Estimated by eye from the w1280
 * image; tune here, then check with `/about?faces`.
 */
export const PHOTO_WIDTH = 1706;
export const PHOTO_HEIGHT = 2559;

export type Point = { x: number; y: number };

export type FamilyFace = {
  id: "dad" | "mom" | "baby";
  /** Screen-reader name of the hit target. */
  name: string;
  /** What the marker writes. */
  label: string;
  /** Face ellipse, centre and radii. */
  face: { cx: number; cy: number; rx: number; ry: number };
  /**
   * Arrow shaft: the tail starts in open wall and the label sits ARROW_GAP above
   * it; the tip is derived (arrowTip), ARROW_GAP short of the circle.
   */
  arrow: { from: Point; bend: number };
  /** Slant of the label in degrees. */
  labelRotate: number;
};

export const FAMILY_FACES: readonly FamilyFace[] = [
  {
    id: "dad",
    name: "Dat",
    label: "me",
    face: { cx: 610, cy: 1350, rx: 115, ry: 145 },
    arrow: { from: { x: 430, y: 880 }, bend: 0.22 },
    labelRotate: -6,
  },
  {
    id: "mom",
    name: "Dat’s wife",
    label: "mah wife",
    face: { cx: 1045, cy: 1418, rx: 110, ry: 135 },
    arrow: { from: { x: 1170, y: 930 }, bend: -0.2 },
    labelRotate: 4,
  },
  {
    id: "baby",
    name: "Dat’s son",
    label: "mini-me",
    face: { cx: 715, cy: 1635, rx: 95, ry: 108 },
    arrow: { from: { x: 830, y: 1090 }, bend: 0.18 },
    labelRotate: -3,
  },
];

/** The one gap, in image px: label to arrow tail, and arrow tip to circle. */
export const ARROW_GAP = 48;

/** How far the drawn circle reaches past the face ellipse, drift and jitter included. */
export const CIRCLE_REACH = 1.45;

/** Where the arrow ends: on the line from the arrow's tail to the face, ARROW_GAP outside the circle. */
export function arrowTip(face: FamilyFace): Point {
  const { cx, cy, rx, ry } = face.face;
  const dx = face.arrow.from.x - cx;
  const dy = face.arrow.from.y - cy;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const edge = 1 / Math.hypot(ux / rx, uy / ry);
  const reach = edge * CIRCLE_REACH + ARROW_GAP;

  return { x: cx + ux * reach, y: cy + uy * reach };
}

/** Label baseline centre: ARROW_GAP above the arrow's tail. */
export function labelAnchor(face: FamilyFace): Point {
  return { x: face.arrow.from.x, y: face.arrow.from.y - ARROW_GAP };
}

/** Hit-target rectangle in percent of the photo, from the face ellipse. */
export function hitBox(face: FamilyFace["face"]) {
  const pad = 1.15;

  return {
    left: ((face.cx - face.rx * pad) / PHOTO_WIDTH) * 100,
    top: ((face.cy - face.ry * pad) / PHOTO_HEIGHT) * 100,
    width: ((face.rx * 2 * pad) / PHOTO_WIDTH) * 100,
    height: ((face.ry * 2 * pad) / PHOTO_HEIGHT) * 100,
  };
}
