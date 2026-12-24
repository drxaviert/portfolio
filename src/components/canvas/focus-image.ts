import * as THREE from "three";
import type { ImageMedia } from "@/lib/media-types";
import { imageTextureSource, pickFocusImage } from "./media-sources";
import type { MediaEnv } from "./media-types";
import { beginPerf, markPerf, perfEnabled } from "./perf";

/** The hi-res texture of the opened image tile (pf-h2p.59). */
export function createFocusImages(env: MediaEnv) {
  const { items, renderer, loader } = env;
  const focusTextures = new Map<number, THREE.Texture>();
  /** A queued hi-res focus texture upgrade, cancelled on close/unmount. */
  let focusUpgrade: { id: number; idle: boolean } | null = null;
  /** Invalidates an in-flight hi-res image load across close/step. */
  let focusTextureRequest = 0;

  /**
   * Progressive image upgrade: the tile texture is already on screen. Load
   * the smallest source that covers the focused plane's device pixels.
   */
  function upgradeFocusTexture(index: number): void {
    const media = items[index]?.media;
    if (!media || media.kind !== "image") return;
    if (env.transition().phase !== "open" || env.transition().index !== index)
      return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const neededWidth = Math.round(env.transition().focusWidth * dpr);
    const loadedWidth = imageTextureSource(media).width;

    if (neededWidth <= loadedWidth) {
      markPerf("hi-res-skip", {
        index,
        dpr,
        neededWidth,
        loadedWidth,
        reason: "covered",
      });
      return;
    }

    const existing = focusTextures.get(index);
    if (existing) {
      applyFocusTexture(index, existing);
      return;
    }

    const picked = pickFocusImage(media, neededWidth);
    if (!picked) return;
    const { primary, fallback } = picked;

    // No source beats the tile texture; re-uploading it is pure cost.
    if (primary.width <= loadedWidth) {
      markPerf("hi-res-skip", {
        index,
        dpr,
        neededWidth,
        loadedWidth,
        reason: "no-larger-source",
      });
      return;
    }

    markPerf("hi-res-load", {
      index,
      dpr,
      neededWidth,
      loadedWidth,
      width: primary.width,
      format: primary.format,
      fallback: fallback?.format,
      fallbackWidth: fallback?.width,
      url: primary.url,
    });

    const request = ++focusTextureRequest;
    const loadSource = (
      source: ImageMedia["sources"][number],
      next: ImageMedia["sources"][number] | null,
    ): void => {
      const texture = loader.load(
        source.url,
        () => {
          if (
            env.disposed() ||
            request !== focusTextureRequest ||
            env.transition().phase !== "open" ||
            env.transition().viewerOwned ||
            env.transition().index !== index
          ) {
            texture.dispose();
            return;
          }

          configure(texture);

          // Upload once, after the motion, then swap the focused plane.
          if (perfEnabled) {
            const endUpload = beginPerf("texture-upload", {
              url: source.url,
              stage: "hi-res",
              format: source.format,
            });
            renderer.initTexture(texture);
            endUpload();
          } else {
            renderer.initTexture(texture);
          }
          focusTextures.set(index, texture);
          applyFocusTexture(index, texture);
        },
        undefined,
        () => {
          texture.dispose();
          if (request !== focusTextureRequest) return;
          if (next && next.url !== source.url) {
            markPerf("hi-res-fallback", {
              index,
              from: source.format,
              to: next.format,
              width: next.width,
            });
            loadSource(next, null);
            return;
          }
          markPerf("hi-res-error", {
            index,
            url: source.url,
          });
        },
      );
    };

    loadSource(primary, fallback);
  }

  function configure(texture: THREE.Texture): void {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  }

  /** A return to an open still: the sharp image is already decoded. */
  function seedFocusTexture(index: number, image: HTMLImageElement): void {
    const texture = new THREE.Texture(image);
    configure(texture);
    texture.needsUpdate = true;
    focusTextures.set(index, texture);
    applyFocusTexture(index, texture);
  }

  function cancelFocusUpgrade(): void {
    focusTextureRequest += 1;
    if (!focusUpgrade) return;
    if (focusUpgrade.idle) window.cancelIdleCallback?.(focusUpgrade.id);
    else window.clearTimeout(focusUpgrade.id);
    focusUpgrade = null;
  }

  /**
   * Queue the hi-res upgrade for browser idle time, after the chrome has
   * settled. The timeout keeps it from being starved on a busy page; Safari
   * without requestIdleCallback falls back to the old fixed delay.
   */
  function scheduleFocusUpgrade(index: number): void {
    cancelFocusUpgrade();

    const run = () => {
      focusUpgrade = null;
      upgradeFocusTexture(index);
    };

    if (typeof window.requestIdleCallback === "function") {
      focusUpgrade = {
        id: window.requestIdleCallback(run, { timeout: 1200 }),
        idle: true,
      };
    } else {
      focusUpgrade = { id: window.setTimeout(run, 250), idle: false };
    }
  }

  function applyFocusTexture(index: number, texture: THREE.Texture): void {
    const current = env.transition();
    if (
      current.phase !== "open" ||
      current.viewerOwned ||
      current.index !== index ||
      !current.plane
    ) {
      return;
    }

    current.plane.material.uniforms.uTexture.value = texture;
    current.plane.material.uniforms.uDecodeVideo.value = 0;
    current.plane.loaded = true;
    if (perfEnabled) markPerf("hi-res-swap", { index });
    env.renderScene();
    env.updateDebug();
  }

  function disposeFocusTexture(index: number): void {
    const texture = focusTextures.get(index);
    if (!texture) return;

    focusTextures.delete(index);
    texture.dispose();
  }

  return {
    schedule: scheduleFocusUpgrade,
    cancel: cancelFocusUpgrade,
    get: (index: number): THREE.Texture | undefined => focusTextures.get(index),
    count: (): number => focusTextures.size,
    image: (index: number): HTMLImageElement | undefined =>
      focusTextures.get(index)?.image as HTMLImageElement | undefined,
    seed: seedFocusTexture,
    release: disposeFocusTexture,
    dispose(): void {
      for (const texture of focusTextures.values()) {
        texture.dispose();
      }
      focusTextures.clear();
    },
  };
}
