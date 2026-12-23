import * as THREE from "three";
import { BP } from "@/lib/breakpoints";
import { INTRO } from "./intro";
import type { createPreloads } from "./media-preload";
import type {
  FocusVideoEntry,
  MediaDebug,
  Plane,
  VideoEntry,
  VideoEnv,
} from "./media-types";
import { beginPerf, markPerf, perfEnabled } from "./perf";
import type { createTileTextures } from "./tile-textures";
import { TRANSITION } from "./transition";

const CAMERA_Z = INTRO.cameraToZ;

/**
 * Canvas video budget. Videos already playing stay playing until their plane
 * leaves the viewport plus margin; new starts are rate-limited so a fast drag
 * never opens a dozen decoders in one frame.
 */
const VIDEO_TUNING = {
  desktopPlaying: 24,
  mobilePlaying: 6,
  /** The visible set is recomputed this often, starting at most one video. */
  checkMs: 80,
  /** Extra screen px around the viewport that counts as visible. */
  margin: 160,
  /**
   * New starts wait out fast motion. Videos already playing are never paused
   * for speed; this only keeps decoder starts off the fast-drag path.
   */
  startFreezeEnterSpeed: 3,
  startFreezeExitSpeed: 0.4,
  startFreezeSettleMs: 220,
} as const;

/**
 * The tile videos: the grid decoders with their budget, the full-res focus
 * video warmed on hover, and their hand-off through open and close
 * (pf-h2p.59).
 */
export function createVideoTextures(
  env: VideoEnv,
  tiles: ReturnType<typeof createTileTextures>,
  preloads: ReturnType<typeof createPreloads>,
  videoHost: HTMLElement,
) {
  const { items, renderer } = env;
  const videoEntries = new Map<number, VideoEntry>();
  /** The hovered/opened full-res video frame and its texture. */
  const focusVideos = new Map<number, FocusVideoEntry>();
  let videoCheckAt = 0;
  let videoUploads = 0;
  let startsFrozen = false;
  let startsSettledAt = 0;
  const videoOff =
    new URLSearchParams(window.location.search).get("video") === "0";

  function applyVideoTexture(itemIndex: number, entry: VideoEntry): void {
    if (!entry.texture) return;
    const transition = env.transition();

    for (const plane of env.planes()) {
      if (plane.itemIndex !== itemIndex || !plane.isVideo) continue;

      // Keep the glide's chosen focus texture; the 480p fallback takes over
      // at open-ready only when the full-res warm frame is not available.
      if (
        transition.phase === "opening" &&
        !transition.viewerOwned &&
        transition.index === itemIndex
      ) {
        continue;
      }

      plane.material.uniforms.uTexture.value = entry.texture;
      plane.material.uniforms.uDecodeVideo.value = 1;
      plane.loaded = true;
    }

    if (perfEnabled) {
      markPerf("video-texture-swap", {
        index: itemIndex,
        src: entry.element.currentSrc,
      });
    }

    entry.bound = true;
  }

  function bindPlaneTexture(plane: Plane, texture: THREE.Texture): void {
    plane.material.uniforms.uTexture.value = texture;
    plane.material.uniforms.uDecodeVideo.value = 1;
    plane.loaded = true;
  }

  function cancelFocusUpload(entry: FocusVideoEntry): void {
    if (!entry.upload) return;
    if (entry.upload.idle) window.cancelIdleCallback?.(entry.upload.id);
    else window.clearTimeout(entry.upload.id);
    entry.upload = null;
  }

  function cancelFocusFrame(entry: FocusVideoEntry): void {
    if (entry.frameRequest === null) return;
    entry.element.cancelVideoFrameCallback?.(entry.frameRequest);
    entry.frameRequest = null;
  }

  function disposeFocusVideo(index: number): void {
    const entry = focusVideos.get(index);
    if (!entry) return;

    cancelFocusUpload(entry);
    window.clearTimeout(entry.seekTimer);
    cancelFocusFrame(entry);
    entry.element.pause();
    entry.texture.dispose();
    focusVideos.delete(index);
  }

  /**
   * The viewer owns the slides now: drop the full-res decoder, its texture
   * and the warm preload source. The grid tile has already been rebound.
   */
  function releaseFocusVideo(index: number): void {
    const entry = focusVideos.get(index);
    if (!entry) return;

    const media = items[index]?.media;
    disposeFocusVideo(index);

    if (!media || media.kind !== "video") return;
    const key = `video:${media.id}`;
    preloads.drop(key);
  }

  function scheduleFocusFrame(entry: FocusVideoEntry, index: number): void {
    if (entry.frameRequest !== null) return;
    if (typeof entry.element.requestVideoFrameCallback !== "function") {
      return;
    }

    entry.frameRequest = entry.element.requestVideoFrameCallback(() => {
      entry.frameRequest = null;
      if (
        env.disposed() ||
        focusVideos.get(index) !== entry ||
        !entry.playing
      ) {
        return;
      }

      const now = performance.now();
      if (now - entry.lastUpload >= 30) {
        entry.lastUpload = now;
        entry.texture.needsUpdate = true;
        env.wake();
      }

      scheduleFocusFrame(entry, index);
    });
  }

  function scheduleFocusWarmUpload(
    entry: FocusVideoEntry,
    index: number,
  ): void {
    if (entry.upload) return;

    const run = () => {
      const transition = env.transition();
      entry.upload = null;
      if (env.disposed() || focusVideos.get(index) !== entry) return;
      if (entry.element.readyState < 2) return;

      const endUpload = beginPerf("focus-video-warm", {
        index,
        width: entry.element.videoWidth,
        height: entry.element.videoHeight,
        at: Number(entry.element.currentTime.toFixed(2)),
      });
      const startedAt = performance.now();
      entry.texture.needsUpdate = true;
      renderer.initTexture(entry.texture);
      entry.warmMs = performance.now() - startedAt;
      entry.warmAt = entry.element.currentTime;
      entry.ready = true;
      entry.lastUpload = performance.now();
      endUpload();

      markPerf("focus-video-warm-ready", {
        index,
        width: entry.element.videoWidth,
        height: entry.element.videoHeight,
        phase: transition.phase,
      });

      // The open may already be running if the hover/pointerdown warm was
      // late. Bind the frame when it lands; the 480p stayed until now.
      if (
        (transition.phase === "opening" || transition.phase === "open") &&
        transition.index === index &&
        !transition.viewerOwned
      ) {
        applyFocusVideoTexture(index, entry);
      }
      if (transition.phase === "open" && transition.index === index) {
        startFocusVideo(entry, index);
      }
    };

    if (typeof window.requestIdleCallback === "function") {
      entry.upload = {
        id: window.requestIdleCallback(run, { timeout: 90 }),
        idle: true,
      };
    } else {
      entry.upload = { id: window.setTimeout(run, 0), idle: false };
    }
  }

  function scheduleFocusWarmSeek(entry: FocusVideoEntry, index: number): void {
    const grid = videoEntries.get(index);
    const gridTime = grid?.element.currentTime;
    const seekTo =
      gridTime !== undefined && Number.isFinite(gridTime)
        ? gridTime
        : entry.element.currentTime;

    window.clearTimeout(entry.seekTimer);

    if (
      entry.element.readyState >= 2 &&
      Math.abs(entry.element.currentTime - seekTo) < 0.04
    ) {
      scheduleFocusWarmUpload(entry, index);
      return;
    }

    const onSeeked = () => {
      entry.element.removeEventListener("seeked", onSeeked);
      scheduleFocusWarmUpload(entry, index);
    };

    entry.element.addEventListener("seeked", onSeeked, { once: true });
    try {
      entry.element.currentTime = seekTo;
    } catch {
      onSeeked();
      return;
    }

    // A paused seek can miss its event on a partially buffered clip.
    entry.seekTimer = window.setTimeout(() => {
      entry.element.removeEventListener("seeked", onSeeked);
      if (entry.element.readyState >= 2) {
        scheduleFocusWarmUpload(entry, index);
      }
    }, 300);
  }

  function warmFocusVideo(index: number): void {
    const media = items[index]?.media;
    if (!media || media.kind !== "video" || videoOff) return;

    const key = `video:${media.id}`;
    preloads.keepWarm(key);

    for (const [otherIndex] of focusVideos) {
      if (otherIndex !== index) disposeFocusVideo(otherIndex);
    }

    const existing = focusVideos.get(index);
    if (existing) {
      if (!existing.playing) scheduleFocusWarmSeek(existing, index);
      return;
    }

    const preload = preloads.get(key);
    if (!preload) {
      void preloads.preload(index).then((ok) => {
        if (ok) warmFocusVideo(index);
      });
      return;
    }

    const element = preload.elements[0];
    if (!(element instanceof HTMLVideoElement)) return;

    // The grid entries set these before creating their texture; a video
    // element left at 0x0 layout can upload a black WebGL frame.
    if (element.videoWidth > 0) {
      element.width = element.videoWidth;
      element.height = element.videoHeight;
    }
    element.addEventListener(
      "loadedmetadata",
      () => {
        element.width = element.videoWidth;
        element.height = element.videoHeight;
      },
      { once: true },
    );

    const texture = new THREE.Texture(element);
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    const entry: FocusVideoEntry = {
      index,
      element,
      texture,
      ready: false,
      playing: false,
      lastUpload: 0,
      frameRequest: null,
      seekTimer: 0,
      upload: null,
      warmMs: null,
      warmAt: 0,
    };
    focusVideos.set(index, entry);

    void preload.ready.then((ok) => {
      if (!ok || env.disposed() || focusVideos.get(index) !== entry) return;
      scheduleFocusWarmSeek(entry, index);
    });

    if (element.readyState >= 2) scheduleFocusWarmSeek(entry, index);
  }

  function applyFocusVideoTexture(index: number, entry: FocusVideoEntry): void {
    const transition = env.transition();
    if (transition.phase !== "opening" && transition.phase !== "open") {
      return;
    }
    if (
      transition.viewerOwned ||
      transition.index !== index ||
      !transition.plane
    ) {
      return;
    }

    bindPlaneTexture(transition.plane, entry.texture);
    markPerf("focus-video-swap", {
      index,
      width: entry.element.videoWidth,
      height: entry.element.videoHeight,
      at: Number(entry.element.currentTime.toFixed(2)),
      phase: transition.phase,
    });
    env.renderScene();
    env.updateDebug();
  }

  function startFocusVideo(entry: FocusVideoEntry, index: number): void {
    if (!entry.ready || entry.playing) {
      if (entry.playing) scheduleFocusFrame(entry, index);
      return;
    }

    entry.playing = true;
    entry.lastUpload = performance.now();
    entry.element.muted = true;
    entry.element.loop = true;
    entry.element.playsInline = true;

    // The full-res focus owns the plane; stop the 480p grid decoder.
    const grid = videoEntries.get(index);
    if (grid && !grid.element.paused) {
      grid.element.pause();
      grid.playing = false;
    }

    void entry.element.play().catch(() => {
      entry.playing = false;
    });
    scheduleFocusFrame(entry, index);
    env.wake();
  }

  function pauseFocusVideo(index: number): void {
    const entry = focusVideos.get(index);
    if (!entry) return;
    entry.playing = false;
    entry.element.pause();
    cancelFocusFrame(entry);
  }

  function restoreVideoTexture(index: number): void {
    const media = items[index]?.media;
    if (!media || media.kind !== "video") return;

    const entry = videoEntries.get(index);
    if (entry?.texture) applyVideoTexture(index, entry);
    else tiles.applyPosterTexture(index);
  }

  /** The canvas-owned viewer is showing a video on the focused plane. */
  function openVideoIsLive(): boolean {
    const transition = env.transition();
    if (transition.phase !== "open" || transition.viewerOwned) return false;

    const media =
      transition.index >= 0 ? items[transition.index]?.media : undefined;
    return media?.kind === "video";
  }

  /** The motion landed: swap the 480p fallback for the live full-res clip. */
  function resumeOpenVideo(index: number): void {
    const media = items[index]?.media;
    if (!media || media.kind !== "video") return;

    const focus = focusVideos.get(index);
    if (focus?.ready) {
      applyFocusVideoTexture(index, focus);
      startFocusVideo(focus, index);

      const grid = videoEntries.get(index);
      if (grid && !grid.element.paused) {
        grid.element.pause();
        grid.playing = false;
      }

      markPerf("open-video-live", {
        index,
        source: "focus",
        width: focus.element.videoWidth,
        height: focus.element.videoHeight,
        at: Number(focus.element.currentTime.toFixed(2)),
      });
      env.wake();
      return;
    }

    const entry = videoEntries.get(index) ?? ensureVideoEntry(index);
    if (!entry) return;

    if (entry.ready) applyVideoTexture(index, entry);

    startVideo(entry);
    markPerf("open-video-live", {
      index,
      source: "canvas",
      ready: entry.ready,
      paused: entry.element.paused,
    });
    env.wake();
  }

  function disposeVideoEntry(itemIndex: number): void {
    const entry = videoEntries.get(itemIndex);
    if (!entry) return;

    entry.element.pause();

    if (
      entry.frameRequest !== null &&
      typeof entry.element.cancelVideoFrameCallback === "function"
    ) {
      entry.element.cancelVideoFrameCallback(entry.frameRequest);
      entry.frameRequest = null;
    }

    entry.element.removeAttribute("src");
    entry.element.load();
    entry.element.remove();
    entry.texture?.dispose();
    videoEntries.delete(itemIndex);
    tiles.applyPosterTexture(itemIndex);
  }

  function pauseAllVideos(): void {
    for (const entry of videoEntries.values()) {
      if (!entry.element.paused) entry.element.pause();
      entry.playing = false;
    }

    env.updateDebug();
  }

  function hasPlayingVideos(): boolean {
    for (const entry of videoEntries.values()) {
      if (entry.playing || !entry.element.paused) return true;
    }

    return false;
  }

  function startVideo(entry: VideoEntry): void {
    if (!entry.element.paused) return;

    if (perfEnabled) {
      const endPlay = beginPerf("video-play", {
        src: entry.element.currentSrc,
        tile: true,
      });
      void entry.element.play().then(
        () => endPlay({ ok: true }),
        () => {
          entry.failed = true;
          entry.playing = false;
          endPlay({ ok: false });
        },
      );
      return;
    }

    void entry.element.play().catch(() => {
      entry.failed = true;
      entry.playing = false;
    });
  }

  /** Browsers without requestVideoFrameCallback upload on a 33ms cadence. */
  function updateVideoFallback(now: number): void {
    for (const [itemIndex, entry] of videoEntries) {
      if (!entry.texture || entry.texture.needsUpdate) continue;
      if (entry.element.paused) continue;
      if (typeof entry.element.requestVideoFrameCallback === "function") {
        continue;
      }
      if (now - entry.lastUpload < 33) continue;

      entry.lastUpload = now;
      entry.texture.needsUpdate = true;
      if (!entry.bound) applyVideoTexture(itemIndex, entry);
    }

    for (const entry of focusVideos.values()) {
      if (entry.element.paused || !entry.playing) continue;
      if (typeof entry.element.requestVideoFrameCallback === "function") {
        continue;
      }
      if (now - entry.lastUpload < 33) continue;

      entry.lastUpload = now;
      entry.texture.needsUpdate = true;
    }
  }

  function ensureVideoEntry(itemIndex: number): VideoEntry | null {
    const existing = videoEntries.get(itemIndex);
    if (existing) return existing;
    if (videoOff) return null;

    const media = items[itemIndex]?.media;
    if (!media || media.kind !== "video") return null;

    const element = document.createElement("video");
    element.muted = true;
    element.loop = true;
    element.playsInline = true;
    element.crossOrigin = "anonymous";
    element.preload = "auto";
    element.src = (media.canvas ?? media.mp4).url;
    element.setAttribute("aria-hidden", "true");
    element.setAttribute("playsinline", "");
    videoHost.appendChild(element);

    const entry: VideoEntry = {
      element,
      texture: null,
      ready: false,
      playing: false,
      failed: false,
      bound: false,
      lastUpload: 0,
      frameRequest: null,
    };
    videoEntries.set(itemIndex, entry);

    const scheduleFrame = () => {
      if (entry.frameRequest !== null) return;
      if (typeof element.requestVideoFrameCallback !== "function") return;

      entry.frameRequest = element.requestVideoFrameCallback(() => {
        entry.frameRequest = null;
        if (env.disposed() || videoEntries.get(itemIndex) !== entry) return;

        if (entry.texture && performance.now() - entry.lastUpload >= 30) {
          entry.lastUpload = performance.now();
          entry.texture.needsUpdate = true;
          if (!entry.bound) applyVideoTexture(itemIndex, entry);
          env.wake();
        }

        scheduleFrame();
      });
    };

    const markReady = () => {
      if (
        env.disposed() ||
        entry.failed ||
        entry.texture ||
        element.readyState < 2 ||
        videoEntries.get(itemIndex) !== entry
      ) {
        return;
      }

      // A plain Texture (not VideoTexture) uploads only when needsUpdate is
      // set. Three allocates from width/height, so mirror the intrinsic size.
      element.width = element.videoWidth;
      element.height = element.videoHeight;

      const texture = new THREE.Texture(element);
      // Source frames are sRGB. The upload stays RGBA8 and the shader
      // decodes manually (uDecodeVideo), so the colors are not encoded twice.
      texture.colorSpace = THREE.NoColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      texture.onUpdate = () => {
        videoUploads += 1;
        env.onVideoUpload(videoUploads);
      };

      entry.texture = texture;
      entry.lastUpload = performance.now();
      entry.ready = true;
      scheduleFrame();
      env.wake();
    };

    element.addEventListener("loadedmetadata", () => {
      element.width = element.videoWidth;
      element.height = element.videoHeight;
    });
    element.addEventListener("loadeddata", markReady);
    element.addEventListener("canplay", markReady);
    element.addEventListener("seeked", () => {
      if (!entry.texture) return;

      entry.texture.needsUpdate = true;
      entry.lastUpload = performance.now();
      env.wake();
    });
    element.addEventListener("playing", () => {
      entry.playing = true;
      scheduleFrame();
      env.wake();
    });
    element.addEventListener("pause", () => {
      entry.playing = false;
    });
    element.addEventListener("error", () => {
      entry.failed = true;
      entry.playing = false;
    });

    return entry;
  }

  function syncVideos(now: number): boolean {
    const transition = env.transition();
    const width = env.width();
    const height = env.height();
    if (videoOff || document.hidden) {
      pauseAllVideos();
      return false;
    }
    if (env.paused()) {
      // The canvas-owned open keeps the clicked clip live through the glide
      // so no decoder restarts on the landing frame.
      if (transition.phase === "opening" && !transition.viewerOwned) {
        return false;
      }

      // The landed open shows one video on the focused plane. The full-res
      // warm focus owns it when ready; otherwise the 480p decoder falls back.
      if (openVideoIsLive()) {
        const focus = focusVideos.get(transition.index);
        if (focus?.ready) {
          for (const entry of videoEntries.values()) {
            if (!entry.element.paused) {
              entry.element.pause();
              entry.playing = false;
            }
          }
          startFocusVideo(focus, transition.index);
          return true;
        }

        for (const [itemIndex, entry] of videoEntries) {
          if (itemIndex !== transition.index && !entry.element.paused) {
            entry.element.pause();
          }
        }

        const entry = videoEntries.get(transition.index);
        if (entry && !entry.failed) {
          startVideo(entry);
          return true;
        }
      }

      pauseAllVideos();
      for (const [index] of focusVideos) pauseFocusVideo(index);
      return false;
    }

    // Posters lead the intro; videos join once the last opacity tween has
    // finished (or the reduced-motion fade).
    if (!env.introVideos()) {
      if (videoEntries.size > 0) pauseAllVideos();
      return false;
    }

    // Only leaving the viewport plus margin pauses a video. During the open
    // transition the clicked clip keeps playing; the rest pause once faded.
    if (transition.phase === "opening") {
      if (now - transition.startedAt >= TRANSITION.fadeOutMs) {
        for (const [itemIndex, entry] of videoEntries) {
          if (itemIndex !== transition.index && !entry.element.paused) {
            entry.element.pause();
          }
        }
      }

      return hasPlayingVideos();
    }

    if (now - videoCheckAt < VIDEO_TUNING.checkMs) {
      return hasPlayingVideos();
    }

    videoCheckAt = now;

    const scale = CAMERA_Z / env.camera.position.z;
    const margin = VIDEO_TUNING.margin;
    const candidates = new Map<number, number>();

    for (const plane of env.planes()) {
      if (!plane.isVideo || !plane.mesh.visible || plane.opacity < 0.05) {
        continue;
      }

      const centreX = width / 2 + plane.mesh.position.x * scale;
      const centreY = height / 2 - plane.mesh.position.y * scale;
      const halfWidth = (plane.mesh.scale.x * scale) / 2;
      const halfHeight = (plane.mesh.scale.y * scale) / 2;

      if (
        centreX + halfWidth < -margin ||
        centreX - halfWidth > width + margin ||
        centreY + halfHeight < -margin ||
        centreY - halfHeight > height + margin
      ) {
        continue;
      }

      const distance = Math.hypot(centreX - width / 2, centreY - height / 2);
      const previous = candidates.get(plane.itemIndex);

      if (previous === undefined || distance < previous) {
        candidates.set(plane.itemIndex, distance);
      }
    }

    const sorted = [...candidates.entries()].sort((a, b) => a[1] - b[1]);
    const mobile = width < BP.md;
    const maxPlaying = mobile
      ? VIDEO_TUNING.mobilePlaying
      : VIDEO_TUNING.desktopPlaying;

    // Leaving the viewport plus margin is the only reason a playing video
    // stops. Everything still visible stays in the set, even when a drag
    // brings new planes in.
    const kept = new Set(candidates.keys());

    for (const itemIndex of [...videoEntries.keys()]) {
      if (!kept.has(itemIndex)) disposeVideoEntry(itemIndex);
    }

    // Create at most one new element per check, nearest the centre first.
    for (const [itemIndex] of sorted) {
      if (!videoEntries.has(itemIndex)) {
        ensureVideoEntry(itemIndex);
        break;
      }
    }

    let active = 0;
    for (const entry of videoEntries.values()) {
      if (entry.playing || !entry.element.paused) active += 1;
    }

    const speed = env.panSpeed();
    const fast =
      env.panIsDragging() || speed > VIDEO_TUNING.startFreezeEnterSpeed;

    if (fast) {
      startsSettledAt = 0;
      startsFrozen = true;
    } else if (startsFrozen) {
      if (speed > VIDEO_TUNING.startFreezeExitSpeed) {
        startsSettledAt = 0;
      } else if (startsSettledAt === 0) {
        startsSettledAt = now;
      } else if (now - startsSettledAt >= VIDEO_TUNING.startFreezeSettleMs) {
        startsFrozen = false;
      }
    }

    // At most one new decoder per check, nearest the centre first. If the
    // cap is full the entry waits for a plane to leave rather than pausing
    // one that is already playing.
    if (active < maxPlaying && !startsFrozen) {
      for (const [itemIndex] of sorted) {
        const entry = videoEntries.get(itemIndex);
        if (!entry || entry.failed || !entry.element.paused) continue;

        startVideo(entry);
        break;
      }
    }

    return hasPlayingVideos();
  }

  function waitFrames(count: number): Promise<void> {
    return new Promise((resolve) => {
      let remaining = count;

      const step = () => {
        remaining -= 1;
        if (remaining <= 0) resolve();
        else requestAnimationFrame(step);
      };

      requestAnimationFrame(step);
    });
  }

  async function waitForVideoEntry(
    entry: VideoEntry,
    timeoutMs: number,
  ): Promise<void> {
    const start = performance.now();

    while (
      !entry.ready &&
      !entry.failed &&
      performance.now() - start < timeoutMs
    ) {
      await new Promise((resolve) => window.setTimeout(resolve, 16));
    }
  }

  async function seekVideo(entry: VideoEntry, time: number): Promise<void> {
    const video = entry.element;

    if (!(video.duration > 0)) return;

    const target = ((time % video.duration) + video.duration) % video.duration;

    if (Math.abs(video.currentTime - target) < 0.04) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener("seeked", finish);
        resolve();
      };

      video.addEventListener("seeked", finish, { once: true });
      try {
        video.currentTime = target;
      } catch {
        finish();
      }
      window.setTimeout(finish, 450);
    });
  }

  /**
   * The open starts: bind the best frame already on the GPU to the clicked
   * plane. Full-res-first, then the live 480p, then the poster.
   */
  function bindForOpen(plane: Plane): void {
    const media = items[plane.itemIndex]?.media;
    if (!media || media.kind !== "video") return;

    const focus = focusVideos.get(plane.itemIndex);
    if (focus?.ready) {
      bindPlaneTexture(plane, focus.texture);
      const grid = videoEntries.get(plane.itemIndex);
      if (grid && !grid.element.paused) {
        grid.element.pause();
        grid.playing = false;
      }
      markPerf("focus-video-open", {
        index: plane.itemIndex,
        width: focus.element.videoWidth,
        height: focus.element.videoHeight,
        at: Number(focus.element.currentTime.toFixed(2)),
      });
    } else {
      const grid = videoEntries.get(plane.itemIndex);
      if (grid?.texture) {
        bindPlaneTexture(plane, grid.texture);
      } else {
        tiles.applyPosterToPlane(plane);
      }
    }
  }

  function pauseGridVideo(index: number): void {
    const grid = videoEntries.get(index);
    if (grid) {
      grid.element.pause();
      grid.playing = false;
    }
  }

  /**
   * A viewer-owned close: put the grid clip on the planes at the viewer's
   * time before the FLIP lands. Resolves once that frame has had two paints.
   */
  async function syncToViewer(
    index: number,
    time: number | undefined,
  ): Promise<void> {
    let entry: VideoEntry | null = videoEntries.get(index) ?? null;
    if (!entry) entry = ensureVideoEntry(index);

    if (entry) {
      entry.element.pause();

      if (!entry.texture) await waitForVideoEntry(entry, 500);
      if (entry.texture) applyVideoTexture(index, entry);

      if (entry.texture && time !== undefined) {
        await seekVideo(entry, time);
        entry.texture.needsUpdate = true;
        entry.lastUpload = performance.now();
        await waitFrames(2);
      }
    }
  }

  /**
   * The grid decoder was frozen when the full-res focus took the plane. Put it
   * at the frame the viewer actually watched before the tile is shown again,
   * so closing does not jump backwards.
   */
  function seekGridVideo(index: number, time: number): void {
    const grid = videoEntries.get(index) ?? ensureVideoEntry(index);
    if (!grid) return;

    grid.element.pause();
    void seekVideo(grid, time).then(() => {
      if (env.disposed() || !grid.texture) return;
      grid.texture.needsUpdate = true;
      grid.lastUpload = performance.now();
    });
  }

  function writeDebug(debug: MediaDebug, openPlane: Plane | null): void {
    debug.videoEntries = videoEntries.size;

    let playingVideos = 0;
    let videoTextures = 0;
    for (const video of videoEntries.values()) {
      if (video.playing) playingVideos += 1;
      if (video.texture) videoTextures += 1;
    }

    debug.videosPlaying = playingVideos;
    debug.videoTextures = videoTextures;
    debug.videoUploads = videoUploads;
    debug.videoPlanesBound = env.planes().filter((plane) => {
      const video = videoEntries.get(plane.itemIndex);
      return Boolean(
        video?.texture &&
        plane.material.uniforms.uTexture.value === video.texture,
      );
    }).length;

    const focusEntry = focusVideos.values().next().value as
      FocusVideoEntry | undefined;
    debug.focusVideo = focusEntry
      ? {
          index: focusEntry.index,
          ready: focusEntry.ready,
          playing: focusEntry.playing,
          width: focusEntry.element.videoWidth,
          height: focusEntry.element.videoHeight,
          warmMs:
            focusEntry.warmMs === null
              ? null
              : Number(focusEntry.warmMs.toFixed(2)),
          warmAt: Number(focusEntry.warmAt.toFixed(2)),
          currentTime: Number(focusEntry.element.currentTime.toFixed(2)),
          bound: Boolean(
            openPlane &&
            openPlane.material.uniforms.uTexture.value === focusEntry.texture,
          ),
          version: focusEntry.texture.version,
          src: focusEntry.element.currentSrc.split("/").slice(-1)[0] ?? "",
        }
      : null;
  }

  return {
    sync: syncVideos,
    uploadFallback: updateVideoFallback,
    pauseAll: pauseAllVideos,
    isOpenLive: openVideoIsLive,
    resumeOpen: resumeOpenVideo,
    bindForOpen,
    restore: restoreVideoTexture,
    warmFocus: warmFocusVideo,
    releaseFocus: releaseFocusVideo,
    pauseGrid: pauseGridVideo,
    syncToViewer,
    seekGrid: seekGridVideo,
    writeDebug,
    /** The grid copy's clock, if the tile has a decoder. */
    time: (index: number): number | undefined =>
      videoEntries.get(index)?.element.currentTime,
    /** The warm full-res clip's clock, once its frame is on the GPU. */
    focusTime(index: number): number | undefined {
      const focus = focusVideos.get(index);
      return focus?.ready ? focus.element.currentTime : undefined;
    },
    pauseAllFocus(): void {
      for (const focusIndex of focusVideos.keys()) {
        pauseFocusVideo(focusIndex);
      }
    },
    /** The texture a rebuilt plane can keep showing. */
    boundTexture(index: number): THREE.Texture | null {
      const entry = videoEntries.get(index);
      return entry?.ready && entry.bound ? entry.texture : null;
    },
    /** After a resize, the warm focus frame goes back on the open plane. */
    bindFocused(plane: Plane, index: number): void {
      const focus = focusVideos.get(index);
      if (focus?.ready) bindPlaneTexture(plane, focus.texture);
    },
    /** Synchronous part of unmount: nothing decodes after this. */
    silence(): void {
      pauseAllVideos();
      for (const entry of focusVideos.values()) entry.element.pause();
    },
    disposeGrid(): void {
      for (const itemIndex of [...videoEntries.keys()]) {
        disposeVideoEntry(itemIndex);
      }
    },
    disposeFocus(): void {
      for (const index of [...focusVideos.keys()]) {
        disposeFocusVideo(index);
      }
      focusVideos.clear();
    },
  };
}
