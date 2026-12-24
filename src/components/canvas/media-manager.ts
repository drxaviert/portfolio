import * as THREE from "three";
import { createFocusImages } from "./focus-image";
import { createPreloads } from "./media-preload";
import type { MediaDebug, Plane, VideoEnv } from "./media-types";
import { createTileTextures } from "./tile-textures";
import { createVideoTextures } from "./video-textures";

/**
 * Everything the canvas draws from and decodes: tile textures, preloads, the
 * hi-res focus image and the videos, with their budgets and disposal. The
 * effect keeps rendering and interaction and talks only to this (pf-h2p.59).
 */
export function createMediaManager({
  hostElement,
  ...options
}: Omit<VideoEnv, "loader"> & { hostElement: HTMLElement }) {
  const env: VideoEnv = { ...options, loader: new THREE.TextureLoader() };
  const { items } = env;
  const videoHost = document.createElement("div");
  videoHost.style.cssText =
    "position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  videoHost.setAttribute("aria-hidden", "true");
  hostElement.appendChild(videoHost);

  const tiles = createTileTextures(env);
  const preloads = createPreloads(items, videoHost);
  const images = createFocusImages(env);
  const videos = createVideoTextures(env, tiles, preloads, videoHost);

  /** Put the tile's normal grid texture back on every copy of an item. */
  function restoreGridTexture(index: number): void {
    const media = items[index]?.media;
    if (!media) return;

    if (media.kind === "video") {
      videos.restore(index);
      return;
    }

    for (const plane of env.planes()) {
      if (plane.itemIndex !== index) continue;
      const entry = tiles.get(plane.textureUrl);
      if (!entry) continue;

      plane.material.uniforms.uTexture.value = entry.texture;
      plane.material.uniforms.uDecodeVideo.value = 0;
      plane.loaded = entry.loaded;
    }
  }

  return {
    // Tile textures, for building planes and timing the intro.
    ensureTexture: tiles.ensure,
    seedPoster: tiles.seedPoster,
    loadedPosters: tiles.loadedPosters,
    videoTexture: videos.boundTexture,
    texturesLoadedMs: tiles.loadMs,
    startedAt: tiles.startedAt,

    /** An open is likely: fetch the file and warm a video's first frame. */
    warm(index: number): void {
      void preloads.preload(index);
      videos.warmFocus(index);
    },

    // Per frame.
    sync: videos.sync,
    uploadFallback: videos.uploadFallback,
    pauseAll: videos.pauseAll,
    isOpenVideoLive: videos.isOpenLive,

    // Open.
    bindForOpen: videos.bindForOpen,
    videoTime: videos.time,
    resumeOpenVideo: videos.resumeOpen,
    scheduleImageUpgrade: images.schedule,
    cancelImageUpgrade: images.cancel,
    focusImage: images.image,
    seedFocusImage: images.seed,
    /** After a resize, the sharpest ready texture goes back on the open plane. */
    bindFocused(plane: Plane, index: number): void {
      const upgraded = images.get(index);
      if (upgraded) {
        plane.material.uniforms.uTexture.value = upgraded;
        plane.material.uniforms.uDecodeVideo.value = 0;
      }
      videos.bindFocused(plane, index);
    },

    // Close and hand-off.
    /** The DOM viewer took over: back to tile textures, nothing left playing. */
    releaseOpened(index: number): void {
      restoreGridTexture(index);
      // The grid clip carried the open when the full-res one was not ready;
      // nobody sees it now, and only the viewer's own clip may play.
      videos.pauseGrid(index);
      if (items[index]?.media?.kind === "video") videos.releaseFocus(index);
      else images.release(index);
    },
    /** A close landed: back to tile textures, drop the hi-res ones. */
    restoreAndRelease(index: number): void {
      restoreGridTexture(index);
      images.release(index);
      videos.releaseFocus(index);
    },
    syncToViewer: videos.syncToViewer,
    focusTime: videos.focusTime,
    pauseFocus: videos.pauseAllFocus,
    seekGridVideo: videos.seekGrid,

    writeDebug(debug: MediaDebug, openPlane: Plane | null): void {
      debug.texturesLoaded = tiles.loadedCount();
      debug.texturesTotal = tiles.count();
      debug.textureLoadMs = tiles.loadMs();
      videos.writeDebug(debug, openPlane);
      debug.focusTextures = images.count();
    },

    // Unmount, in this order: silence() now, the rest once the next route
    // has painted (see teardown.ts).
    silence(): void {
      videos.silence();
      preloads.cancelAll();
    },
    releaseVideos(): void {
      videos.disposeGrid();
      videoHost.remove();
    },
    releaseTextures(): void {
      tiles.dispose();
      images.dispose();
      videos.disposeFocus();
    },
  };
}
