import type { MediaFocal } from "@/lib/media-types";

/** The parts of a DOMRect the poses need. */
export type Box = { left: number; top: number; width: number; height: number };

type Picture = { width: number; height: number; focal?: MediaFocal };

/** Under this many px (or this share of scale) two boxes are the same box. */
const SAME = 0.1;

/**
 * Where the whole picture lies when `box` draws it with `object-fit: cover`,
 * cropped parts included, on the manifest's focal point.
 */
export function coverBox(box: Box, picture: Picture): Box {
  const ratio = picture.width / picture.height;
  const width = Math.max(box.width, box.height * ratio);
  const height = Math.max(box.height, box.width / ratio);
  const { x, y } = picture.focal ?? { x: 50, y: 50 };

  return {
    left: box.left + ((box.width - width) * x) / 100,
    top: box.top + ((box.height - height) * y) / 100,
    width,
    height,
  };
}

/**
 * The pose that lays the lightbox's picture over the picture a thumbnail shows
 * through its frame. The lightbox frame flies from the thumbnail's frame, which is
 * right only for a picture that fills it: a drifting one (parallax.css) is taller
 * than its frame and slid, so without this the picture would jump in scale and
 * place on the first frame of the flight and again on the last of the way back.
 *
 * Shares of the picture's own box, so the lightbox's size does not matter. Null
 * when the picture fills its frame, and there is nothing to undo.
 */
export function picturePose(frame: Box, picture: Box): string | null {
  if (!(frame.width > 0 && frame.height > 0)) return null;

  const dx = picture.left - frame.left;
  const dy = picture.top - frame.top;
  const dw = picture.width - frame.width;
  const dh = picture.height - frame.height;

  if ([dx, dy, dw, dh].every((delta) => Math.abs(delta) < SAME)) return null;

  const x = (dx / frame.width) * 100;
  const y = (dy / frame.height) * 100;
  const sx = picture.width / frame.width;
  const sy = picture.height / frame.height;

  return `translate(${x}%, ${y}%) scale(${sx}, ${sy})`;
}

/**
 * What is on screen of a picture: the frame that shows it, and the whole picture
 * behind that frame, cropped parts included. Both move in straight lines from one
 * view to the next, so a picture keeps its proportions at every moment (the mix
 * of two boxes of one shape has that shape) and never stops covering its frame.
 */
export type View = { frame: Box; picture: Box; radius: number };

const mix = (a: number, b: number, share: number) => a + (b - a) * share;

const mixBox = (a: Box, b: Box, share: number): Box => ({
  left: mix(a.left, b.left, share),
  top: mix(a.top, b.top, share),
  width: mix(a.width, b.width, share),
  height: mix(a.height, b.height, share),
});

export function mixView(from: View, to: View, share: number): View {
  return {
    frame: mixBox(from.frame, to.frame, share),
    picture: mixBox(from.picture, to.picture, share),
    radius: mix(from.radius, to.radius, share),
  };
}

const px = (value: number) => `${Number(value.toFixed(4))}px`;

/**
 * The styles that draw a view with an element that rests at `rest` and is shaped
 * like the picture: one scale for both axes (origin top left), and a clip to the
 * frame. The clip is scaled with the element, so its edges and its corners are
 * divided by the scale: on screen the radius is the view's own.
 */
export function clipPose(rest: Box, { frame, picture, radius }: View) {
  const scale = picture.width / rest.width;
  const inside = (edge: number) => px(Math.max(0, edge) / scale);
  const top = inside(frame.top - picture.top);
  const left = inside(frame.left - picture.left);
  const right = inside(
    picture.left + picture.width - (frame.left + frame.width),
  );
  const bottom = inside(
    picture.top + picture.height - (frame.top + frame.height),
  );

  return {
    transform: `translate(${px(picture.left - rest.left)}, ${px(picture.top - rest.top)}) scale(${Number(scale.toFixed(6))})`,
    clipPath: `inset(${top} ${right} ${bottom} ${left} round ${px(radius / scale)})`,
  };
}

/** How many straight pieces a morph is made of. */
const PIECES = 64;

/**
 * The way from one view to another, for an element that rests at `rest`.
 *
 * The scale is straight from end to end, but a clip divided by it is not, and two
 * layers with one frame would part at the edges between samples. It bends most
 * where the picture is small, so the samples are even in scale and not in time:
 * within a tenth of a pixel for the site's own shapes, and a third from a 10:1
 * strip to a portrait (zoom-pose.test.ts).
 */
export function morphKeyframes(rest: Box, from: View, to: View): Keyframe[] {
  const grows = to.picture.width / from.picture.width;
  const shareAt = (i: number) =>
    Math.abs(grows - 1) < 0.001
      ? i / PIECES
      : (grows ** (i / PIECES) - 1) / (grows - 1);

  return Array.from({ length: PIECES + 1 }, (_, i) => {
    const offset = i === PIECES ? 1 : Math.min(Math.max(shareAt(i), 0), 1);

    return {
      ...clipPose(rest, mixView(from, to, offset)),
      // The clip has the corners; the element's own would be scaled.
      borderRadius: "0px",
      offset,
    };
  });
}
