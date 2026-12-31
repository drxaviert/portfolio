import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LINK_SWELL, LINK_SWELL_QUERY } from "./config";
import { LinkRoom, roomToOpen } from "./link-room";

describe("LinkRoom", () => {
  it("adds nothing to the text or to the link's name", () => {
    const { container } = render(
      <p>
        Say hello at{" "}
        <LinkRoom text="me@mail.com">
          <a href="mailto:me@mail.com">me@mail.com</a>.
        </LinkRoom>
      </p>,
    );
    expect(container.textContent).toBe("Say hello at me@mail.com.");
    expect(screen.getAllByRole("link", { name: "me@mail.com" })).toHaveLength(
      1,
    );
  });

  it("holds about what the link grows by, from the config", () => {
    // Measured in the browser: 163.6px at rest and 213.9px open, at 16px.
    const grows = (213.9 - 163.6) / 16;
    expect(LINK_SWELL.size).toBe(1.35);
    expect(Math.abs(roomToOpen("chao@dattran.design") - grows)).toBeLessThan(
      0.1,
    );
  });

  it("holds it exactly where links open, and gives all of it back", () => {
    const css = readFileSync(`${import.meta.dirname}/link-room.css`, "utf8");
    expect(css).toContain(`@media ${LINK_SWELL_QUERY} {`);
    expect(css).toMatch(/hold \{\s*width: var\(--link-room\);/);
    expect(css).toMatch(/margin-left: calc\(-1 \* var\(--link-room\)\);/);
  });
});
