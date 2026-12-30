/**
 * Colour maths for the aurora, in sRGB bytes and OKLab. DOM-free, so it can be
 * unit tested.
 */

export type Rgb = readonly [number, number, number];

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const toLinear = (v: number) => {
  const c = v / 255;

  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const fromLinear = (v: number) =>
  255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

export const toLab = (c: Rgb): Rgb => {
  const [r, g, b] = [toLinear(c[0]), toLinear(c[1]), toLinear(c[2])];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/** OKLab to sRGB on a 0..255 scale; outside that range the colour does not exist in sRGB. */
const fromLabRaw = (c: Rgb): Rgb => {
  const l = (c[0] + 0.3963377774 * c[1] + 0.2158037573 * c[2]) ** 3;
  const m = (c[0] - 0.1055613458 * c[1] - 0.0638541728 * c[2]) ** 3;
  const s = (c[0] - 0.0894841775 * c[1] - 1.291485548 * c[2]) ** 3;

  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
};

export const fromLab = (c: Rgb): Rgb => {
  const [r, g, b] = fromLabRaw(c);
  const clip = (v: number) => Math.min(255, Math.max(0, v));

  return [clip(r), clip(g), clip(b)];
};

/**
 * Multiply a colour's chroma by `gain` and keep its lightness and hue. Where
 * sRGB cannot show that much, it takes the most it can, so nothing clips.
 */
export function enrich(color: Rgb, gain: number): Rgb {
  const [l, a, b] = toLab(color);
  const at = (k: number): Rgb => [l, a * k, b * k];
  const fits = (k: number) =>
    fromLabRaw(at(k)).every((v) => v >= -0.01 && v <= 255.01);

  if (fits(gain)) return fromLab(at(gain));

  let low = Math.min(1, gain);
  let high = gain;

  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2;

    if (fits(mid)) low = mid;
    else high = mid;
  }

  return fromLab(at(low));
}

/** Mix in OKLab: the midpoint of two hues keeps its chroma instead of greying. */
export const mixLab = (a: Rgb, b: Rgb, t: number): Rgb =>
  fromLab(mixRgb(toLab(a), toLab(b), t));

/**
 * Turn a colour's hue toward another colour's by `amount` (0 leaves it, 1 takes
 * the hue), keeping its own lightness and chroma, so it is no fainter or
 * stronger than before.
 */
export function turnHue(color: Rgb, toward: Rgb, amount: number): Rgb {
  const [l, a, b] = toLab(color);
  const [, ta, tb] = toLab(toward);
  const chroma = Math.hypot(a, b);
  const target = Math.hypot(ta, tb);

  // A grey has no hue to turn, or to turn toward.
  if (chroma < 1e-4 || target < 1e-4) return color;

  const x = (a / chroma) * (1 - amount) + (ta / target) * amount;
  const y = (b / chroma) * (1 - amount) + (tb / target) * amount;
  const length = Math.hypot(x, y);

  if (length < 1e-4) return color;

  return fromLab([l, (x / length) * chroma, (y / length) * chroma]);
}
