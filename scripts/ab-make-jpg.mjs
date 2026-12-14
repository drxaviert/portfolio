// Dev-only (pf-3x9.123): writes w640/w1280/w1706 .jpg next to the local About
// photo so `/about?ab=jpg` has a file to load. media/local is gitignored.
import sharp from "sharp";
import { existsSync } from "node:fs";

const id = "beautyplus-20260923102451269-save-a01b9d7d40";
const dir = `media/local/media/${id}`;
for (const w of [640, 1280, 1706]) {
  const src = `${dir}/w${w}.webp`;
  if (existsSync(src))
    await sharp(src).jpeg({ quality: 85 }).toFile(`${dir}/w${w}.jpg`);
}
