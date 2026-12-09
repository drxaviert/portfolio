import { afterEach, describe, expect, it } from "vitest";
import { drawerVariant } from "./drawer-variant";
import { capsuleElement, findOrigin } from "./use-morph";

function mount() {
  document.body.innerHTML = `
    <div data-nav-dock><a href="/work" aria-label="Work">Work</a></div>
    <div data-work-card="a-study">card</div>`;
  const card = document.querySelector<HTMLElement>("[data-work-card]")!;
  // jsdom lays nothing out: give the card the box that makes it "on screen".
  card.getClientRects = () => [new DOMRect(0, 0, 100, 100)] as never;
  card.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);

  return card;
}

afterEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  document.body.innerHTML = "";
});

describe("drawer variant", () => {
  it("defaults to scale and ignores an unknown name", () => {
    expect(drawerVariant()).toBe("scale");

    window.history.replaceState(null, "", "/?drawer=nope");
    expect(drawerVariant()).toBe("scale");
  });

  it("remembers the URL's choice for the tab", () => {
    window.history.replaceState(null, "", "/?drawer=capsule");
    expect(drawerVariant()).toBe("capsule");

    window.history.replaceState(null, "", "/work/a-study");
    expect(drawerVariant()).toBe("capsule");
  });

  it("opens a study from its card, except in the capsule variant", () => {
    const card = mount();
    expect(findOrigin("a-study")).toBe(card);

    window.history.replaceState(null, "", "/?drawer=slide");
    expect(findOrigin("a-study")).toBe(card);

    window.history.replaceState(null, "", "/?drawer=capsule");
    expect(findOrigin("a-study")).toBe(capsuleElement());
  });
});
