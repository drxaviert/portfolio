import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loopTab, openDialog, tabStops } from "./tab-loop";

const byId = (id: string) => document.getElementById(id)!;

/** Presses Tab and says who has focus, or "browser" when it was left to it. */
function tab(ids: string[], shiftKey = false): string {
  const event = new KeyboardEvent("keydown", {
    key: "Tab",
    shiftKey,
    cancelable: true,
  });
  loopTab(event, ids.map(byId));

  return event.defaultPrevented ? document.activeElement!.id : "browser";
}

beforeEach(() => {
  // jsdom lays nothing out: everything counts as rendered unless it says not.
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (
    this: Element,
  ) {
    return (this.hasAttribute("data-gone")
      ? []
      : [{}]) as unknown as DOMRectList;
  });
  document.body.innerHTML = `
    <main id="panel">
      <h1 id="title" tabindex="-1">Work</h1>
      <a id="a" href="/a">a</a>
      <a id="b" href="/b">b</a>
      <a id="c" href="/c" data-gone>c</a>
      <button id="d" disabled>d</button>
      <div inert><button id="e">e</button></div>
    </main>
    <nav id="nav">
      <a id="home" href="/">home</a>
      <button id="day" tabindex="-1">day</button>
      <button id="night" tabindex="0">night</button>
      <button id="auto" tabindex="-1">auto</button>
    </nav>`;
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("tabStops", () => {
  it("lists only what Tab reaches", () => {
    const ids = (root: string) => tabStops(byId(root)).map(({ id }) => id);

    expect(ids("panel")).toEqual(["a", "b"]);
    // A radio group is one stop: the checked button.
    expect(ids("nav")).toEqual(["home", "night"]);
    expect(ids("home")).toEqual(["home"]);
    expect(tabStops(null)).toEqual([]);
  });

  it("skips a control that is laid out but hidden", () => {
    byId("b").style.visibility = "hidden";

    expect(tabStops(byId("panel")).map(({ id }) => id)).toEqual(["a"]);
  });
});

describe("loopTab", () => {
  const groups = ["panel", "nav"];

  it("joins the groups at their ends and leaves the rest to the browser", () => {
    byId("a").focus();
    expect(tab(groups)).toBe("browser");
    byId("b").focus();
    expect(tab(groups)).toBe("home");
    // Night is the last stop although Auto, unreachable, comes after it.
    byId("night").focus();
    expect(tab(groups)).toBe("a");
    expect(tab(groups, true)).toBe("night");
    byId("home").focus();
    expect(tab(groups, true)).toBe("b");
  });

  it("carries on from a control Tab itself skips", () => {
    // A press leaves focus on a segment that is not the checked one.
    byId("day").focus();
    expect(tab(groups)).toBe("browser");
    byId("auto").focus();
    expect(tab(groups)).toBe("a");
  });

  it("enters at the first stop from a landed heading or from nowhere", () => {
    byId("title").focus();
    expect(tab(groups)).toBe("a");
    byId("title").focus();
    expect(tab(groups, true)).toBe("night");
    (document.activeElement as HTMLElement).blur();
    expect(tab(groups)).toBe("a");
  });

  it("keeps a single layer to itself", () => {
    byId("night").focus();
    expect(tab(["nav"])).toBe("home");
    expect(tab(["nav"], true)).toBe("night");
  });

  it("ignores other keys", () => {
    byId("night").focus();
    const event = new KeyboardEvent("keydown", { key: "a", cancelable: true });
    loopTab(event, [byId("nav")]);

    expect(event.defaultPrevented).toBe(false);
  });
});

it("finds the full-screen view that is open", () => {
  expect(openDialog()).toBeNull();
  document.body.insertAdjacentHTML("beforeend", "<dialog></dialog>");
  expect(openDialog()).toBeNull();
  document.querySelector("dialog")!.setAttribute("open", "");
  expect(openDialog()).toBe(document.querySelector("dialog"));
});
