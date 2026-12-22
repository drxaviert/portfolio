import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentType, ReactNode } from "react";
import { describe, expect, it } from "vitest";
import type { WorkMeta } from "@/lib/work";
import { Figure } from "./media-parts";
import { mdxComponents } from "./mdx-components";
import { IntroBand } from "./parts";

/*
 * Worst case for the reader and the home carousel (pf-h2p.4): an RTL title
 * and a long unbreakable token. Every text block takes dir="auto" so Arabic
 * or Hebrew copy aligns and orders by its own first strong character, and the
 * containers wrap the token with overflow-wrap: anywhere instead of growing.
 */
const RTL = "دراسة حالة: نظام التصميم";
const TOKEN = `https://example.com/${"a".repeat(200)}`;

const css = (path: string) =>
  readFileSync(join(process.cwd(), "src/components", path), "utf8");

function block(source: string, selector: string): string {
  const start = source.indexOf(`${selector} {`);
  expect(start, `${selector} exists`).toBeGreaterThanOrEqual(0);
  return source.slice(start, source.indexOf("}", start));
}

describe("RTL titles and long tokens", () => {
  it("gives the reader's intro and MDX blocks a dir-aware direction", () => {
    const meta = {
      title: RTL,
      subtitle: TOKEN,
      role: RTL,
      year: "2026",
    } as WorkMeta;
    const { container } = render(<IntroBand meta={meta} />);

    for (const el of container.querySelectorAll("h1, dd")) {
      expect(el.getAttribute("dir")).toBe("auto");
    }

    const blocks = ["h2", "p", "ul", "ol", "blockquote"] as const;
    for (const tag of blocks) {
      const Tag = mdxComponents[tag] as ComponentType<{ children: ReactNode }>;
      const { container: c } = render(
        <Tag>
          {tag === "ul" || tag === "ol" ? <li>{RTL}</li> : `${RTL} ${TOKEN}`}
        </Tag>,
      );
      expect(c.querySelector(tag)?.getAttribute("dir"), tag).toBe("auto");
    }
  });

  it("gives figure captions a dir-aware direction", () => {
    const { container } = render(<Figure caption={`${RTL} ${TOKEN}`} />);
    expect(container.querySelector("figcaption")?.getAttribute("dir")).toBe(
      "auto",
    );
  });

  it("wraps long unbreakable tokens instead of overflowing", () => {
    // Inherited by every block in the reader column.
    expect(block(css("work/reader.css"), ".wd-reader-column")).toMatch(
      /overflow-wrap:\s*anywhere/,
    );
    const list = css("work/work-list.css");
    expect(block(list, ".wd-work-title")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(block(list, ".wd-work-summary")).toMatch(
      /overflow-wrap:\s*anywhere/,
    );
    const art = css("home/art-card/art-card.css");
    expect(block(art, ".art-card-title")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(block(art, ".art-dialog-title")).toMatch(
      /overflow-wrap:\s*anywhere/,
    );
  });
});
