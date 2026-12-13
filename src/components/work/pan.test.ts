import { beforeEach, describe, expect, it } from "vitest";
import { panActive, readPanVariant } from "./pan";

describe("pan variant", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("defaults to the capsule flight", () => {
    expect(readPanVariant()).toBe("capsule");
  });

  it("reads ?pan= and remembers it", () => {
    window.history.replaceState(null, "", "/?pan=grow");
    expect(readPanVariant()).toBe("grow");
    window.history.replaceState(null, "", "/");
    expect(readPanVariant()).toBe("grow");
  });

  it("ignores an unknown value", () => {
    window.history.replaceState(null, "", "/?pan=sideways");
    expect(readPanVariant()).toBe("capsule");
  });

  it("is off under reduced motion", () => {
    window.history.replaceState(null, "", "/?pan=below");
    expect(panActive(true)).toBeNull();
  });
});
