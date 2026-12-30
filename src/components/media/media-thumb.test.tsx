import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MediaThumb } from "./media-thumb";

const small = { url: "/thumbs/a.webp", width: 384, height: 216 };
const large = { url: "/thumbs/a-672.webp", width: 672, height: 378 };
const wide = { url: "/thumbs/a-1344.webp", width: 1344, height: 756 };
const show = (
  still: Parameters<typeof MediaThumb>[0]["still"],
  tileSizes: string | undefined = "643px",
) => {
  const { container } = render(
    <MediaThumb still={still} tileSizes={tileSizes} />,
  );
  return {
    img: container.querySelector("img")!,
    source: () => container.querySelector("source"),
  };
};
const fail = (img: HTMLImageElement, url: string) => {
  Object.defineProperty(img, "currentSrc", {
    configurable: true,
    value: `http://localhost${url}`,
  });
  fireEvent.error(img);
};

describe("MediaThumb", () => {
  it("offers a tile its two files from 1024, and a phone the small one", () => {
    const { img, source } = show({ ...small, large, wide });

    expect(source()).toHaveAttribute(
      "srcset",
      "/thumbs/a-672.webp 672w, /thumbs/a-1344.webp 1344w",
    );
    expect(source()).toHaveAttribute("media", "(min-width: 1024px)");
    expect(source()).toHaveAttribute("sizes", "643px");
    expect(img).toHaveAttribute("src", small.url);
  });

  it("falls back one file at a time when one is missing", () => {
    const { img, source } = show({ ...small, large, wide });
    fail(img, wide.url);
    expect(source()).toHaveAttribute("srcset", "/thumbs/a-672.webp 672w");
    fail(img, large.url);
    expect(source()).toBeNull();
    fail(img, small.url);
    expect(img).toHaveAttribute("src", small.url);
  });

  it("needs no tile file at all", () => {
    expect(show(small).source()).toBeNull();
    expect(show({ ...small, large }, "").source()).toBeNull();
  });
});
