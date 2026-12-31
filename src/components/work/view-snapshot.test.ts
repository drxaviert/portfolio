// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { freezeVideos } from "./view-snapshot";

afterEach(() => vi.restoreAllMocks());

it("replaces a decoded video copy with a canvas keeping its class and style", () => {
  const source = document.createElement("div");
  source.innerHTML =
    '<video class="m" data-shown="cut" style="object-fit:cover"></video>';
  const clone = source.cloneNode(true) as HTMLElement;
  const video = source.querySelector("video")!;
  Object.defineProperty(video, "readyState", { value: 4 });
  Object.defineProperty(video, "videoWidth", { value: 320 });
  Object.defineProperty(video, "videoHeight", { value: 180 });
  const draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: draw,
  } as unknown as CanvasRenderingContext2D);

  freezeVideos(source, clone);

  const canvas = clone.querySelector("canvas")!;
  expect(clone.querySelector("video")).toBeNull();
  expect(canvas.className).toBe("m");
  expect(canvas.dataset.shown).toBe("cut");
  expect(canvas.getAttribute("style")).toContain("object-fit");
  expect(draw).toHaveBeenCalledWith(video, 0, 0);
});

it("draws the held frame of a tile again, which a cloned canvas loses", () => {
  const source = document.createElement("div");
  source.innerHTML = "<canvas></canvas><canvas data-held></canvas>";
  const clone = source.cloneNode(true) as HTMLElement;
  const draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: draw,
  } as unknown as CanvasRenderingContext2D);

  freezeVideos(source, clone);

  expect(draw).toHaveBeenCalledTimes(1);
  expect(draw).toHaveBeenCalledWith(
    source.querySelector("canvas[data-held]"),
    0,
    0,
  );
});

it("leaves the copy alone when the live video has no frame yet", () => {
  const source = document.createElement("div");
  source.innerHTML = "<video></video>";
  const clone = source.cloneNode(true) as HTMLElement;
  freezeVideos(source, clone);
  expect(clone.querySelector("video")).not.toBeNull();
});
