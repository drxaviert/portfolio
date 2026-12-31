import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinkSwell } from "./link-swell";
import { runLinkSwell } from "./runner";

const copy = (
  <p>
    I work at{" "}
    <a href="https://example.com" className="wd-link">
      Good Form
    </a>
    .
  </p>
);

afterEach(() => vi.unstubAllGlobals());

describe("LinkSwell", () => {
  it("leaves the copy as it was written: whole links, one name each", () => {
    const { container } = render(
      <LinkSwell links=".wd-link" className="copy">
        {copy}
      </LinkSwell>,
    );
    expect(container.querySelector(".copy")!.innerHTML).toBe(
      '<p>I work at <a href="https://example.com" class="wd-link">Good Form</a>.</p>',
    );
    expect(screen.getAllByRole("link", { name: "Good Form" })).toHaveLength(1);
    expect(
      container.querySelector(".link-swell-layer")!.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("does nothing in a browser without custom highlights", () => {
    vi.stubGlobal("CSS", {});
    const host = document.createElement("div");
    const layer = document.createElement("div");
    const listen = vi.spyOn(host, "addEventListener");
    const stop = runLinkSwell({
      host,
      layer,
      links: "a",
      config: () => {
        throw new Error("read without support");
      },
    });
    expect(listen).not.toHaveBeenCalled();
    expect(layer.shadowRoot).toBeNull();
    expect(stop).not.toThrow();
  });
});
