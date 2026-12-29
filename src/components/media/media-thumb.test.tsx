import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MediaThumb } from "./media-thumb";

const small = { url: "/thumbs/a.webp", width: 384, height: 216 };
const large = { url: "/thumbs/a-672.webp", width: 672, height: 378 };
const img = (still: Parameters<typeof MediaThumb>[0]["still"]) =>
  render(<MediaThumb still={still} />).container.querySelector("img")!;

describe("MediaThumb", () => {
  it("offers the large still to a dense tile", () => {
    const image = img({ ...small, large });

    expect(image).toHaveAttribute(
      "srcset",
      "/thumbs/a.webp 384w, /thumbs/a-672.webp 672w",
    );
    expect(image.getAttribute("sizes")).toContain("(min-width: 1024px) 326px");
  });

  it("falls back to the small one when the large file is missing", () => {
    const image = img({ ...small, large });
    fireEvent.error(image);

    expect(image).not.toHaveAttribute("srcset");
    expect(image).toHaveAttribute("src", small.url);
  });

  it("needs no large still at all", () => {
    expect(img(small)).not.toHaveAttribute("srcset");
  });
});
