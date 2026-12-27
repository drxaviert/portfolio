import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  REPEAT_MS,
  SAME_SPOT_PX,
  layerArrived,
  pressedOutside,
  pressThrough,
  spendPress,
} from "./press";
import { pressOn } from "./test-press";

/** What each surface was asked to do. */
const hits: string[] = [];

function surface(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  const element = host.firstElementChild as HTMLElement;
  document.body.append(element);
  element.addEventListener("click", () => hits.push(element.id));
  element.addEventListener("auxclick", () => hits.push(`${element.id} aux`));

  return element;
}

let page: HTMLElement;
let sheet: HTMLElement;
let dialog: HTMLElement;
/** Event time; every test starts long after the one before it. */
let t = 100_000;

beforeEach(() => {
  t += 100_000;
  hits.length = 0;
  page = surface('<a id="page"></a>');
  sheet = surface('<div id="sheet" data-layer="/work"></div>');
  dialog = surface('<dialog id="dialog" open></dialog>');
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("a press acts on the layer it started on", () => {
  it.each([80, 110, 160, 220, 300, 400])(
    "drops the second click of a mouse double-click %ims on, on the layer it opened",
    (gap) => {
      pressOn(page, { at: t });
      const second = pressOn(dialog, { at: t + gap, detail: 2 });

      expect(hits).toEqual(["page"]);
      // Nor does it move focus or select the word it lands on.
      expect(second).toEqual({ mousedown: false, click: false });
    },
  );

  it.each([80, 110, 160, 220, 300, 380])(
    "drops the second tap %ims on, though a phone counts every tap as 1",
    (gap) => {
      const init = { pointerType: "touch" };
      pressOn(page, { at: t, init });
      pressOn(sheet, { at: t + gap, x: 20, y: 20, init });

      expect(hits).toEqual(["page"]);
    },
  );

  it("drops a triple click, then answers the next one", () => {
    pressOn(page, { at: t });
    pressOn(sheet, { at: t + 150, detail: 2 });
    pressOn(sheet, { at: t + 300, detail: 3 });
    // Somebody who keeps clicking is not ignored for good.
    pressOn(sheet, { at: t + 450, detail: 4 });

    expect(hits).toEqual(["page", "sheet"]);
  });

  it("drops a slow triple tap whole, then answers the next one", () => {
    // Each tap is timed from the one before: the third is 400ms from the first.
    pressOn(page, { at: t });
    pressOn(sheet, { at: t + 200 });
    pressOn(sheet, { at: t + 400 });
    expect(hits).toEqual(["page"]);

    pressOn(sheet, { at: t + 600 });
    expect(hits).toEqual(["page", "sheet"]);
  });

  it("takes a page swapped inside one element for another layer", () => {
    pressOn(sheet, { at: t });
    sheet.dataset.layer = "/work/klaris";
    pressOn(sheet, { at: t + 200, detail: 2 });

    expect(hits).toEqual(["sheet"]);
  });

  it("takes a layer that has moved for another one, the nav going up", () => {
    const top = vi.spyOn(sheet, "getBoundingClientRect");
    top.mockReturnValue(new DOMRect(200, 800, 400, 60));
    pressOn(sheet, { at: t });
    top.mockReturnValue(new DOMRect(150, 700, 400, 60));
    pressOn(sheet, { at: t + 110, detail: 2 });
    // At 768 it is relaid in place first: only its height tells.
    top.mockReturnValue(new DOMRect(200, 800, 400, 54));
    pressOn(sheet, { at: t + 150, detail: 2 });
    expect(hits).toEqual(["sheet"]);

    // A single click it moves under is still one: it lets go of what it pressed.
    pressOn(sheet, { at: t + 200, x: 90 });
    expect(hits).toEqual(["sheet", "sheet"]);
  });

  it("answers a click on something that changes its page while it is held", () => {
    sheet.addEventListener("pointerdown", () => (sheet.dataset.layer = "/new"));
    pressOn(sheet, { at: t });

    expect(hits).toEqual(["sheet"]);
  });

  it("never touches repeated clicks on one layer", () => {
    for (let i = 0; i < 6; i += 1)
      pressOn(page, { at: t + i * 90, detail: i + 1 });

    expect(hits).toHaveLength(6);
  });

  it("answers a quick press somewhere else on the new layer", () => {
    pressOn(page, { at: t });
    pressOn(sheet, { at: t + 200, x: SAME_SPOT_PX + 1 });

    expect(hits).toEqual(["page", "sheet"]);
  });

  it("answers a press on the same spot once the double tap is over", () => {
    pressOn(page, { at: t });
    pressOn(sheet, { at: t + 40 + REPEAT_MS });

    expect(hits).toEqual(["page", "sheet"]);
  });

  it("answers a single tap the phone aims at a control on the next layer", () => {
    pressOn(page, { at: t, release: sheet });

    expect(hits).toEqual(["sheet"]);
  });

  it("holds an impatient second press until the layer has been there a moment", () => {
    pressOn(page, { at: t });
    // The route took two seconds.
    vi.spyOn(performance, "now").mockReturnValue(t + 2000);
    layerArrived();
    pressOn(sheet, { at: t + 2100 });
    expect(hits).toEqual(["page"]);

    pressOn(sheet, { at: t + 2140 + REPEAT_MS });
    expect(hits).toEqual(["page", "sheet"]);
  });

  it("lets a key press in between start afresh: Esc, then a quick click", () => {
    pressOn(page, { at: t });
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    pressOn(sheet, { at: t + 200, detail: 2 });

    expect(hits).toEqual(["page", "sheet"]);
  });

  it("lets a scroll in between start afresh", () => {
    pressOn(page, { at: t });
    window.dispatchEvent(new PointerEvent("pointercancel"));
    pressOn(sheet, { at: t + 200 });

    expect(hits).toEqual(["page", "sheet"]);
  });

  it("never judges the keyboard, a screen reader or a script", () => {
    pressOn(page, { at: t });
    dialog.click();
    dialog.click();

    expect(hits).toEqual(["page", "dialog", "dialog"]);
  });

  it("treats the middle button, which opens links, the same way", () => {
    pressOn(page, { at: t });
    pressOn(sheet, { at: t + 200, detail: 2, init: { button: 1 } });
    pressOn(page, { at: t + 5000, init: { button: 1 } });

    expect(hits).toEqual(["page", "page aux"]);
  });

  it("leaves what the crossfade router hands on to be judged once", () => {
    // phase-switch-input.ts: the browser addresses the press to <html>, and a
    // copy goes to the element that was really under the pointer.
    const root = document.documentElement;
    const forward = (event: Event) => {
      if (event.target !== root) return;
      event.stopImmediatePropagation();
      const copy = new (event.constructor as typeof MouseEvent)(event.type, {
        bubbles: true,
        cancelable: true,
        detail: (event as MouseEvent).detail,
        ...(event.type === "pointerdown" ? { isPrimary: true } : {}),
      });
      // Made a little later than the event it stands for.
      Object.defineProperty(copy, "timeStamp", { value: event.timeStamp + 30 });
      sheet.dispatchEvent(copy);
    };
    const types = ["pointerdown", "mousedown", "click"];
    types.forEach((type) => window.addEventListener(type, forward, true));

    pressOn(root, { at: t });
    expect(hits).toEqual(["sheet"]);

    // A double tap is timed by the browser's event, not by the later copy.
    pressOn(page, { at: t + 5000 });
    pressOn(root, { at: t + 5030 + REPEAT_MS });
    expect(hits).toEqual(["sheet", "page"]);

    types.forEach((type) => window.removeEventListener(type, forward, true));
  });
});

describe("a press that dismissed a layer", () => {
  function dismissOnPress() {
    document.addEventListener("pointerdown", spendPress, {
      capture: true,
      once: true,
    });
  }

  it("does nothing more, and neither does the rest of its double tap", () => {
    dismissOnPress();
    const first = pressOn(page, { at: t });
    pressOn(page, { at: t + 200 });

    expect(hits).toEqual([]);
    // Focus stays with whoever closed the layer.
    expect(first.mousedown).toBe(false);
  });

  it("is over once the press is", () => {
    dismissOnPress();
    // It became a drag: no click came.
    page.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }),
    );
    pressOn(page, { at: t + 5000 });

    expect(hits).toEqual(["page"]);
  });

  it("swallows a modified click too: no new tab from under a menu", () => {
    dismissOnPress();

    expect(pressOn(page, { at: t, init: { ctrlKey: true } }).click).toBe(false);
  });
});

describe("pressThrough", () => {
  /** jsdom has no hit testing; like a browser's, this one skips what is inert. */
  function under(target: Element) {
    document.elementFromPoint = () =>
      target.closest("[inert]") ? null : target;
  }

  afterEach(() => {
    Reflect.deleteProperty(document, "elementFromPoint");
  });

  it.each([
    ["shown", "0.9", ["row"]],
    ["not there yet", "0.2", []],
  ])("hands a press to an inert row that is %s", (_name, opacity, expected) => {
    sheet.innerHTML = `<div style="opacity: ${opacity}"><a id="row"></a></div>`;
    sheet.setAttribute("inert", "");
    // jsdom has the attribute but not the property.
    Object.defineProperty(sheet, "inert", {
      get: () => sheet.hasAttribute("inert"),
      set: (on: boolean) => sheet.toggleAttribute("inert", on),
    });
    const row = document.getElementById("row")!;
    row.addEventListener("click", (event) => {
      event.stopPropagation();
      hits.push("row");
    });
    under(row);
    page.addEventListener("click", (event) => pressThrough(event, sheet));
    pressOn(page, { at: t });

    expect(hits).toEqual(["page", ...expected]);
    expect(sheet).toHaveAttribute("inert");
  });

  it("leaves a drag alone", () => {
    sheet.innerHTML = '<a id="row"></a>';
    under(document.getElementById("row")!);
    page.addEventListener("click", (event) => pressThrough(event, sheet));
    pressOn(page, { at: t, to: { x: 60, y: 0 } });

    expect(hits).toEqual(["page"]);
  });
});

describe("pressedOutside", () => {
  const box = () => {
    vi.spyOn(sheet, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 100, 200, 200),
    );
    return sheet;
  };
  const seen: boolean[] = [];
  const watch = () =>
    dialog.addEventListener("click", (event) =>
      seen.push(pressedOutside(event, box())),
    );

  it.each([
    ["starts and ends outside", { x: 20, y: 20 }, { x: 30, y: 30 }, true],
    [
      "starts inside (a text selection)",
      { x: 150, y: 150 },
      { x: 30, y: 30 },
      false,
    ],
    ["ends inside", { x: 20, y: 20 }, { x: 150, y: 150 }, false],
    [
      "passes through the box to what is behind",
      { x: 150, y: 150 },
      { x: 150, y: 150 },
      false,
    ],
  ])("a press that %s", (_name, from, to, outside) => {
    seen.length = 0;
    watch();
    pressOn(dialog, { at: t, ...from, to });

    expect(seen).toEqual([outside]);
  });
});
