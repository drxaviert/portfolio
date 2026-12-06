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
  /** Arrow shaft: starts in open wall, ends just outside the circle. */
  arrow: { from: Point; to: Point; bend: number };
  /** Left baseline of the label, and its slant in degrees. */
  labelAt: Point;
  labelRotate: number;
};

export const FAMILY_FACES: readonly FamilyFace[] = [
  {
    id: "dad",
    name: "Dat",
    label: "me",
    face: { cx: 610, cy: 1350, rx: 115, ry: 145 },
    arrow: { from: { x: 430, y: 880 }, to: { x: 560, y: 1165 }, bend: 0.22 },
    labelAt: { x: 250, y: 840 },
    labelRotate: -6,
  },
  {
    id: "mom",
    name: "Dat’s wife",
    label: "mah wife",
    face: { cx: 1045, cy: 1418, rx: 110, ry: 135 },
    arrow: { from: { x: 1170, y: 930 }, to: { x: 1075, y: 1230 }, bend: -0.2 },
    labelAt: { x: 960, y: 880 },
    labelRotate: 4,
  },
  {
    id: "baby",
    name: "Dat’s son",
    label: "mini me",
    face: { cx: 715, cy: 1590, rx: 95, ry: 100 },
    arrow: { from: { x: 830, y: 1090 }, to: { x: 770, y: 1455 }, bend: 0.18 },
    labelAt: { x: 640, y: 1040 },
    labelRotate: -3,
  },
];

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
