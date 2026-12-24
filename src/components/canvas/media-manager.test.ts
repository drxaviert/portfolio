import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasItem } from "./infinite-canvas";
import { createMediaManager } from "./media-manager";
import type { CanvasTransition, Plane } from "./media-types";

/**
 * The media lifecycle with fake video elements (pf-h2p.59): jsdom never
 * decodes, so play/pause/load and readiness are driven by the test.
 */

type Fake = HTMLVideoElement & {
  fakeReady: number;
  fakePaused: boolean;
  fakeTime: number;
};

const loads: { url: string; done: () => void; fail: () => void }[] = [];
let hidden = false;
/** Whether play() resolves; false mimics a source that cannot play. */
let playable = true;

function fire(video: HTMLVideoElement, type: string, readyState = 4): void {
  (video as Fake).fakeReady = readyState;
  video.dispatchEvent(new Event(type));
}

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  playable = true;
  loads.length = 0;
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
  const media = HTMLMediaElement.prototype;
  const prop = (name: string, get: (video: Fake) => unknown) =>
    Object.defineProperty(media, name, {
      configurable: true,
      get() {
        return get(this as Fake);
      },
    });
  prop("readyState", (video) => video.fakeReady ?? 0);
  prop("paused", (video) => video.fakePaused ?? true);
  Object.defineProperty(media, "currentTime", {
    configurable: true,
    get(this: Fake) {
      return this.fakeTime ?? 0;
    },
    set(this: Fake, time: number) {
      this.fakeTime = time;
      this.dispatchEvent(new Event("seeked"));
    },
  });
  vi.spyOn(media, "play").mockImplementation(function play(this: Fake) {
    if (!playable) return Promise.reject(new Error("unplayable"));
    this.fakePaused = false;
    this.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  });
  vi.spyOn(media, "pause").mockImplementation(function pause(this: Fake) {
    this.fakePaused = true;
    this.dispatchEvent(new Event("pause"));
  });
  vi.spyOn(media, "load").mockImplementation(() => {});
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(
    (url, onLoad, _onProgress, onError) => {
      const texture = new THREE.Texture<HTMLImageElement>();
      loads.push({
        url,
        done: () => onLoad?.(texture),
        fail: () => onError?.(new Error("404")),
      });
      return texture;
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const name of ["readyState", "paused", "currentTime"]) {
    Reflect.deleteProperty(HTMLMediaElement.prototype, name);
  }
  Reflect.deleteProperty(document, "hidden");
});

function videoItem(n: number): CanvasItem {
  return {
    id: `v${n}`,
    media: {
      kind: "video",
      id: `v${n}`,
      width: 1920,
      height: 1080,
      poster: { jpg: `/v${n}.jpg` },
      mp4: { url: `/v${n}.mp4` },
    },
  } as unknown as CanvasItem;
}

/** A tile 100px square, x world units (= px) from the viewport centre. */
function plane(itemIndex: number, x: number): Plane {
  const mesh = new THREE.Mesh();
  mesh.position.set(x, 0, 0);
  mesh.scale.set(100, 100, 1);
  const uniforms = {
    uTexture: { value: null as THREE.Texture | null },
    uDecodeVideo: { value: 0 },
  };
  return {
    mesh,
    material: { uniforms },
    itemIndex,
    isVideo: true,
    opacity: 1,
    loaded: false,
    textureUrl: `/v${itemIndex}.jpg`,
  } as unknown as Plane;
}

function setup({ count = 3, width = 1440 } = {}) {
  const items = Array.from({ length: count }, (_, i) => videoItem(i));
  const planes = items.map((_, i) => plane(i, i * 10));
  const host = document.createElement("div");
  const camera = new THREE.PerspectiveCamera();
  camera.position.z = 500;
  const state = {
    paused: false,
    disposed: false,
    intro: true,
    transition: {
      phase: "idle",
      index: -1,
      plane: null,
      viewerOwned: false,
    } as unknown as CanvasTransition,
  };
  const renderer = {
    initTexture: vi.fn(),
    capabilities: { getMaxAnisotropy: () => 8 },
  } as unknown as THREE.WebGLRenderer;
  const media = createMediaManager({
    hostElement: host,
    items,
    renderer,
    camera,
    planes: () => planes,
    transition: () => state.transition,
    disposed: () => state.disposed,
    width: () => width,
    height: () => 900,
    paused: () => state.paused,
    introVideos: () => state.intro,
    panSpeed: () => 0,
    panIsDragging: () => false,
    wake: vi.fn(),
    renderScene: vi.fn(),
    updateDebug: vi.fn(),
    onVideoUpload: vi.fn(),
  });
  for (const p of planes) media.ensureTexture(p.textureUrl);

  let now = 0;
  const videos = () => [...host.querySelectorAll("video")] as Fake[];
  /** One budget check: at most one element created and one started. */
  const tick = () => {
    now += 100;
    media.sync(now);
    media.uploadFallback(now);
  };
  /** Check until every tile has a loaded, started decoder. */
  const fill = () => {
    for (let i = 0; i < count * 2; i += 1) {
      tick();
      for (const video of videos()) {
        if (!video.fakeReady) fire(video, "loadeddata");
      }
    }
  };
  const playing = () => videos().filter((video) => !video.paused).length;

  return { media, planes, host, state, videos, tick, fill, playing, renderer };
}

describe("media manager video lifecycle", () => {
  it("creates one decoder per check, nearest first, and binds it", () => {
    const { media, videos, tick } = setup();

    tick();
    expect(videos().map((video) => video.getAttribute("src"))).toEqual([
      "/v0.mp4",
    ]);
    expect(media.videoTexture(0)).toBeNull();

    fire(videos()[0], "loadeddata");
    tick();
    expect(videos()).toHaveLength(2);
    expect(videos()[0].paused).toBe(false);
  });

  it("holds videos until the intro allows them", () => {
    const { state, videos, fill } = setup();
    state.intro = false;

    fill();
    expect(videos()).toHaveLength(0);
  });

  it.each([
    [1440, 24],
    [390, 6],
  ])("at %ipx plays at most %i videos", (width, budget) => {
    const { playing, videos, fill } = setup({ count: 30, width });

    fill();
    expect(videos()).toHaveLength(30);
    expect(playing()).toBe(budget);
  });

  it("evicts a video that leaves the viewport and restores its poster", () => {
    const { media, planes, videos, fill, tick } = setup();
    fill();
    const gone = videos()[0];
    const texture = planes[0].material.uniforms.uTexture.value;
    const dispose = vi.spyOn(texture as THREE.Texture, "dispose");

    planes[0].mesh.position.x = 5000;
    tick();

    expect(gone.isConnected).toBe(false);
    expect(gone.hasAttribute("src")).toBe(false);
    expect(dispose).toHaveBeenCalledOnce();
    expect(planes[0].material.uniforms.uDecodeVideo.value).toBe(0);
    expect(media.videoTime(0)).toBeUndefined();
  });

  it("does not restart a failed video until it has been evicted", () => {
    const { planes, videos, tick, fill } = setup({ count: 1 });
    playable = false;
    tick();
    fire(videos()[0], "error", 0);
    const failed = videos()[0];

    playable = true;
    fill();
    expect(failed.paused).toBe(true);

    planes[0].mesh.position.x = 5000;
    tick();
    planes[0].mesh.position.x = 0;
    fill();
    expect(videos()[0]).not.toBe(failed);
    expect(videos()[0].paused).toBe(false);
  });

  it("keeps the poster of a tile whose image fails to load", () => {
    const { media } = setup({ count: 1 });

    loads[0].fail();
    expect(media.texturesLoadedMs()).toBeNull();
  });

  it("uploads each poster as it arrives and reports when all have", () => {
    const { media, planes } = setup({ count: 2 });

    loads[0].done();
    expect(planes[0].loaded).toBe(true);
    expect(media.texturesLoadedMs()).toBeNull();
    loads[1].done();
    expect(media.texturesLoadedMs()).not.toBeNull();
  });

  it("pauses everything on tab hide and resumes on show", () => {
    const { playing, fill, tick, videos } = setup();
    fill();
    expect(playing()).toBe(3);

    hidden = true;
    tick();
    expect(playing()).toBe(0);
    expect(videos()).toHaveLength(3);

    hidden = false;
    fill();
    expect(playing()).toBe(3);
  });

  it("leaves one video live on the open plane, then none for the viewer", () => {
    const { media, planes, state, playing, fill, tick, videos } = setup();
    fill();
    state.paused = true;
    state.transition = {
      phase: "open",
      index: 1,
      plane: planes[1],
      viewerOwned: false,
    } as unknown as CanvasTransition;

    media.resumeOpenVideo(1);
    tick();
    expect(playing()).toBe(1);
    expect(videos()[1].paused).toBe(false);
    expect(media.isOpenVideoLive()).toBe(true);

    media.releaseOpened(1);
    state.transition.viewerOwned = true;
    tick();
    expect(playing()).toBe(0);
    expect(media.isOpenVideoLive()).toBe(false);
  });

  it("warms a focus video, plays it on open and releases it on close", async () => {
    const { media, planes, state, host, fill, videos } = setup({ count: 1 });
    fill();
    const grid = videos()[0];

    media.warm(0);
    const focus = videos()[1];
    fire(focus, "loadeddata");
    await vi.advanceTimersByTimeAsync(500);
    expect(media.focusTime(0)).toBe(0);

    state.transition = {
      phase: "open",
      index: 0,
      plane: planes[0],
      viewerOwned: false,
    } as unknown as CanvasTransition;
    media.resumeOpenVideo(0);
    expect(focus.paused).toBe(false);
    expect(grid.paused).toBe(true);

    media.restoreAndRelease(0);
    expect(media.focusTime(0)).toBeUndefined();
    expect(focus.isConnected).toBe(false);
    expect(host.querySelectorAll("video")).toHaveLength(1);
    expect(planes[0].material.uniforms.uTexture.value).toBe(
      media.videoTexture(0),
    );
  });

  it("puts the viewer's time on the grid copy before a close", async () => {
    const { media, videos, fill } = setup({ count: 1 });
    fill();
    Object.defineProperty(videos()[0], "duration", { value: 10 });
    vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
      setTimeout(() => step(0), 16),
    );

    const done = media.syncToViewer(0, 4);
    await vi.advanceTimersByTimeAsync(1000);
    await done;

    expect(videos()[0].currentTime).toBe(4);
    expect(videos()[0].paused).toBe(true);
    vi.unstubAllGlobals();
  });

  it("disposes every element and texture on unmount", async () => {
    const { media, host, state, videos, fill } = setup();
    fill();
    media.warm(2);
    fire(videos()[3], "loadeddata");
    await vi.advanceTimersByTimeAsync(0);
    media.warm(2);
    const all = videos();
    const disposed = vi.spyOn(THREE.Texture.prototype, "dispose");

    state.disposed = true;
    media.silence();
    expect(all.every((video) => video.paused)).toBe(true);
    media.releaseVideos();
    media.releaseTextures();

    expect(host.children).toHaveLength(0);
    expect(all.every((video) => !video.hasAttribute("src"))).toBe(true);
    // 3 posters, 3 grid video textures and the warm focus texture.
    expect(disposed).toHaveBeenCalledTimes(7);
  });

  it("stops the grid copy and drops the warm clip on the viewer hand-off", async () => {
    const { media, planes, state, fill, videos } = setup({ count: 1 });
    fill();
    const grid = videos()[0];
    media.warm(0);
    const focus = videos()[1];
    fire(focus, "loadeddata");
    await vi.advanceTimersByTimeAsync(500);
    state.transition = {
      phase: "open",
      index: 0,
      plane: planes[0],
      viewerOwned: false,
    } as unknown as CanvasTransition;
    expect(grid.paused).toBe(false);

    media.releaseOpened(0);

    expect(grid.paused).toBe(true);
    expect(focus.isConnected).toBe(false);
    expect(media.focusTime(0)).toBeUndefined();
  });

  it("puts the warm frame back on a rebuilt open plane", async () => {
    const { media, fill, videos } = setup({ count: 1 });
    fill();
    media.warm(0);
    fire(videos()[1], "loadeddata");
    await vi.advanceTimersByTimeAsync(500);
    const rebuilt = plane(0, 0);

    media.bindFocused(rebuilt, 0);

    expect(rebuilt.material.uniforms.uTexture.value).not.toBeNull();
    expect(rebuilt.material.uniforms.uDecodeVideo.value).toBe(1);
  });

  it("pauses the warm clip as soon as unmount starts", async () => {
    const { media, fill, videos } = setup({ count: 1 });
    fill();
    media.warm(0);
    const focus = videos()[1];
    fire(focus, "loadeddata");
    await vi.advanceTimersByTimeAsync(500);
    await focus.play();

    media.silence();

    expect(focus.paused).toBe(true);
  });

  it("creates a decoder for a close onto a tile that has none", async () => {
    const { media, videos } = setup({ count: 1 });

    const done = media.syncToViewer(0, undefined);
    await vi.advanceTimersByTimeAsync(1000);
    await done;

    expect(videos()).toHaveLength(1);
  });

  it("opens on the poster when no video frame is ready", () => {
    const { media } = setup({ count: 1 });
    const clicked = plane(0, 0);

    media.bindForOpen(clicked);

    expect(clicked.material.uniforms.uTexture.value).not.toBeNull();
    expect(clicked.material.uniforms.uDecodeVideo.value).toBe(0);
  });

  it("draws a seeded poster at once and still loads its file", () => {
    const { media } = setup({ count: 1 });
    const image = document.createElement("img");

    media.seedPoster("/v0.jpg", image);

    const texture = media.ensureTexture("/v0.jpg");
    expect(texture.loaded).toBe(true);
    expect(texture.texture.image).toBe(image);
    expect(loads.filter((load) => load.url === "/v0.jpg")).toHaveLength(1);
  });

  it("keeps a seeded poster when its file fails to load", () => {
    const { media } = setup({ count: 1 });
    const image = document.createElement("img");

    media.seedPoster("/v0.jpg", image);
    loads[0].fail();

    expect(media.loadedPosters()).toEqual(new Map([["/v0.jpg", image]]));
  });

  it("hands on only the images of loaded posters", () => {
    const { media } = setup({ count: 2 });
    expect(media.loadedPosters().size).toBe(0);

    const image = document.createElement("img");
    media.ensureTexture("/v0.jpg").texture.image = image;
    loads[0].done();

    const posters = media.loadedPosters();
    expect([...posters]).toEqual([["/v0.jpg", image]]);

    // A copy: disposing the scene does not change what was handed on.
    media.releaseTextures();
    expect(posters.get("/v0.jpg")).toBe(image);
  });

  it("sends each poster to the GPU when it arrives", () => {
    const { renderer } = setup({ count: 1 });

    loads[0].done();

    expect(renderer.initTexture).toHaveBeenCalledOnce();
  });
});
