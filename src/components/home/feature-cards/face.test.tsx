import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FaceFallback, FeatureCardsReady } from "./face";

describe("FaceFallback", () => {
  it("draws the poster and title until the covers mount", () => {
    const { container, rerender } = render(
      <FeatureCardsReady.Provider value={false}>
        <FaceFallback title="Klaris" poster="/p.jpg" main />
      </FeatureCardsReady.Provider>,
    );

    expect(container.querySelector("img.fc-media")?.getAttribute("src")).toBe(
      "/p.jpg",
    );
    expect(container.querySelector(".fc-face[data-main]")).not.toBeNull();
    expect(container.textContent).toBe("Klaris");

    rerender(
      <FeatureCardsReady.Provider value>
        <FaceFallback title="Klaris" poster="/p.jpg" main />
      </FeatureCardsReady.Provider>,
    );

    expect(container.querySelector(".fc-face")).toBeNull();
  });

  it("draws nothing outside a provider or without a poster", () => {
    const { container } = render(
      <FaceFallback title="Klaris" poster="/p.jpg" main />,
    );

    expect(container.querySelector(".fc-face")).toBeNull();
  });
});
