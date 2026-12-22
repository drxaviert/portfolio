import fs from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IndexRow } from "./index-row";

const row = (props: Partial<Parameters<typeof IndexRow>[0]> = {}) =>
  render(
    <IndexRow
      href="/work/klaris"
      title="Klaris"
      year="2025"
      role="Motion/3D"
      summary="A summary."
      {...props}
    />,
  ).container.querySelector<HTMLElement>(".wd-work-row")!;

describe("IndexRow", () => {
  it("reads year, title, summary, role in that order", () => {
    const link = row();

    expect(link.textContent).toBe("2025KlarisA summary.Motion/3D");
    expect(link).toHaveAttribute("aria-label", "Klaris, 2025, Motion/3D");
    expect(link).toHaveAttribute("href", "/work/klaris");
  });

  it("leaves nothing behind for a missing year or summary", () => {
    const link = row({ year: undefined, summary: undefined });

    expect(link).toHaveAttribute("aria-label", "Klaris, Motion/3D");
    expect(link).toHaveAttribute("data-work-no-year");
    expect(link.querySelector(".wd-work-year, .wd-work-summary")).toBeNull();
  });

  it("draws a decorative lazy still on its focal point, or the orb, or nothing", () => {
    const still = { url: "/thumbs/k.webp", width: 384, height: 216 };
    const frame = row({
      thumb: { ...still, focal: { x: 100, y: 0 } },
    }).querySelector<HTMLElement>(".media-thumb")!;
    const img = frame.querySelector("img")!;

    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(frame.style.getPropertyValue("--media-focal")).toBe("100% 0%");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("width", "384");
    expect(row({ thumb: "orb" }).querySelector(".media-thumb img")).toBeNull();
    expect(row({ thumb: null }).querySelector(".media-thumb")).toBeNull();
  });

  it("keeps the pipe on the line of the word before it", () => {
    const link = row({ title: "Growth Factors | Deciem" });

    expect(link.querySelector(".wd-work-title")!.textContent).toBe(
      "Growth Factors\u00a0| Deciem",
    );
    expect(link.getAttribute("aria-label")).toContain("Factors | Deciem");
  });

  it("keeps the year out of a column of its own below 768", () => {
    const css = fs
      .readFileSync(path.join(__dirname, "work-list.css"), "utf8")
      .replace(/\r\n/g, "\n");
    const narrow = css
      .split("/* ---------- Narrow ---------- */")[1]
      .split("/* ---------- Entrance ---------- */")[0];

    expect(narrow).toMatch(
      /\.wd-work-row \{\s*grid-template-columns: minmax\(0, 1fr\)/,
    );
    expect(narrow).not.toContain("4rem");
  });

  it("keeps the year on one line from 768, with the copy making the room", () => {
    const css = fs
      .readFileSync(path.join(__dirname, "work-list.css"), "utf8")
      .replace(/\r\n/g, "\n");
    const wide = css.match(/@media \(min-width: 768px\) \{[\s\S]*?\n\}/)![0];

    expect(wide).toMatch(/\.wd-work-year \{[^}]*white-space: nowrap;/);
    expect(wide).toMatch(
      /\.wd-work-main \{[^}]*margin-inline-start: max\(\s*0px,\s*3\.25rem \+ 16px/,
    );
  });
});
