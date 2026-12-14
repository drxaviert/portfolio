"use client";

import { useEffect } from "react";
import { abFlags } from "@/lib/ab-flags";

/**
 * Dev-only A/B harness for the /about streak bug (pf-3x9.123). Reads `?ab=`,
 * mirrors it on <html data-ab="...">, injects the CSS that switches one suspect
 * off per flag, and patches the photo's <picture> for the format/decode flags.
 * Renders nothing and does nothing in production. Delete with src/lib/ab-flags.ts.
 */
const CSS = `
/* nofit: the fit scale as layout zoom instead of a transform scale */
html[data-ab~="nofit"] .wd-expand-layer { scale: none !important; zoom: var(--fit) !important; }
html[data-ab~="noblur"] .wd-blur-band { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
html[data-ab~="nofilter"] .family-annotations__marks { filter: none !important; }
html[data-ab~="contain"] .about-photo-fig { contain: paint; isolation: isolate; }
`;

export function AbFlags() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    const flags = abFlags();
    const root = document.documentElement;

    if (flags.length === 0) return;

    root.dataset.ab = flags.join(" ");

    const style = document.createElement("style");
    style.dataset.abFlags = "";
    style.textContent = CSS;
    document.head.append(style);

    const picture = document.querySelector<HTMLPictureElement>(
      ".about-photo-fig picture",
    );
    const img = picture?.querySelector("img");

    if (picture && img) {
      const swap = flags.includes("webp") || flags.includes("jpg");

      if (swap) {
        picture.querySelectorAll("source").forEach((s) => s.remove());
        const ext = flags.includes("jpg") ? "jpg" : "webp";
        const rewrite = (value: string) =>
          value.replace(/\.(avif|webp|jpg)\b/g, `.${ext}`);

        img.srcset = rewrite(img.srcset);
        img.src = rewrite(img.currentSrc || img.src);
      }

      if (flags.includes("decodesync")) {
        img.decoding = "sync";
        void img.decode().catch(() => {});
      }
    }

    return () => {
      style.remove();
      delete root.dataset.ab;
    };
  }, []);

  return null;
}
