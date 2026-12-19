import { describe, expect, it } from "vitest";
import { PHONE_READY, gateApplies, isPhoneReady } from "./mobile-gate-routes";

describe("mobile gate route rule", () => {
  it("lifts the gate on / only", () => {
    expect(PHONE_READY).toEqual(["/"]);
    expect(gateApplies("/")).toBe(false);
  });

  it("handles query, hash and trailing slash as pathname semantics", () => {
    expect(isPhoneReady("/?x=1")).toBe(true);
    expect(isPhoneReady("/#top")).toBe(true);
    expect(isPhoneReady("//")).toBe(true);
    expect(isPhoneReady("/about/")).toBe(false);
  });

  it("keeps every other route gated (exact match, not prefix)", () => {
    for (const path of [
      "/about",
      "/music",
      "/work",
      "/work/some-slug",
      "/contact",
    ]) {
      expect(gateApplies(path)).toBe(true);
    }
  });

  it("keeps /dev ungated, even when forced", () => {
    expect(gateApplies("/dev/example")).toBe(false);
    expect(gateApplies("/dev", true)).toBe(false);
  });

  it("forced (dev ?gate=on) puts the gate back on /", () => {
    expect(gateApplies("/", true)).toBe(true);
  });
});
