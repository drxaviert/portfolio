import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Figure, Row } from "./media-parts";

describe("media row", () => {
  it("renders a three-up row with one placeholder per figure", () => {
    const { container } = render(
      <Row cols={3}>
        <Figure aspect="1 / 1" />
        <Figure aspect="1 / 1" />
        <Figure aspect="1 / 1" />
      </Row>,
    );

    const row = container.querySelector(".wd-fig-row");

    expect(row).toHaveAttribute("data-cols", "3");
    expect(row?.querySelectorAll("figure")).toHaveLength(3);
    expect(
      row?.querySelector<HTMLElement>(".wd-media")?.style.aspectRatio,
    ).toBe("1 / 1");
  });

  it("defaults to two columns", () => {
    const { container } = render(
      <Row>
        <Figure aspect="16 / 9" />
        <Figure aspect="16 / 9" />
      </Row>,
    );

    expect(container.querySelector(".wd-fig-row")).toHaveAttribute(
      "data-cols",
      "2",
    );
  });

  it("stacks both row widths below 768px", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "reader.css"),
      "utf8",
    );

    expect(css).toMatch(
      /@media \(max-width: 767\.98px\)[\s\S]*?\.wd-fig-row\[data-cols="3"\][\s\S]*?grid-template-columns: minmax\(0, 1fr\)/,
    );
  });

  it("server-renders both the three- and two-column deals so no figure jumps on hydration", () => {
    const html = renderToString(
      <Row cols={3} masonry>
        <Figure aspect="1 / 1" caption="a" />
        <Figure aspect="1 / 2" caption="b" />
        <Figure aspect="1 / 1" caption="c" />
      </Row>,
    );

    expect(html).toContain('data-columns="3"');
    expect(html).toContain('data-columns="2"');
    expect(html).toContain("data-pending");
  });

  it("deals a masonry row into three columns, in reading order", () => {
    const { container } = render(
      <Row cols={3} masonry>
        <Figure aspect="1 / 1" caption="a" />
        <Figure aspect="1 / 2" caption="b" />
        <Figure aspect="1 / 1" caption="c" />
        <Figure aspect="1 / 1" caption="d" />
      </Row>,
    );

    const row = container.querySelector(".wd-fig-row");
    const columns = [...container.querySelectorAll(".wd-masonry-col")];

    expect(row).toHaveAttribute("data-masonry");
    expect(columns).toHaveLength(3);
    expect(
      columns.map((col) =>
        [...col.querySelectorAll("figcaption")].map((c) => c.textContent),
      ),
    ).toEqual([["a", "d"], ["b"], ["c"]]);

    // Each cell keeps the index it had in the source, so the zoom can step in
    // reading order instead of down column 1, then column 2.
    expect(
      columns.map((col) =>
        [...col.querySelectorAll("[data-masonry-index]")].map((cell) =>
          cell.getAttribute("data-masonry-index"),
        ),
      ),
    ).toEqual([["0", "3"], ["1"], ["2"]]);
  });

  it("uses one gap token for both masonry axes", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "reader.css"),
      "utf8",
    );

    expect(css).toMatch(
      /\.wd-fig-row\[data-masonry\] \{[^}]*gap: var\(--wd-col-gap\)/,
    );
    expect(css).toMatch(/\.wd-masonry-col \{[^}]*gap: var\(--wd-col-gap\)/);
  });
});
