import * as THREE from "three";
import { textureUrl } from "./media-sources";
import type { MediaEnv, Plane, TextureEntry } from "./media-types";
import { beginPerf, markPerf, perfEnabled } from "./perf";

/** The poster and image textures every tile draws by default (pf-h2p.59). */
export function createTileTextures(env: MediaEnv) {
  const { items, renderer, loader } = env;
  const textures = new Map<string, TextureEntry>();
  const textureStartedAt = performance.now();
  let textureLoadMs: number | null = null;

  function markLoaded(url: string): void {
    for (const plane of env.planes()) {
      if (plane.textureUrl === url) plane.loaded = true;
    }
  }

  function ensureTexture(url: string): TextureEntry {
    const existing = textures.get(url);
    if (existing) return existing;

    let entry: TextureEntry | null = null;
    const texture = loader.load(
      url,
      () => {
        if (env.disposed()) {
          texture.dispose();
          return;
        }

        if (entry) entry.loaded = true;
        markLoaded(url);
        // Upload every poster as it arrives, not when its plane first flies
        // into view during a drag. Already-uploaded textures are a no-op.
        if (perfEnabled) {
          const endUpload = beginPerf("texture-upload", { url });
          renderer.initTexture(texture);
          endUpload();
        } else {
          renderer.initTexture(texture);
        }

        if (textureLoadMs === null) {
          let loaded = 0;
          for (const texture of textures.values()) {
            if (texture.loaded) loaded += 1;
          }

          if (loaded === textures.size) {
            textureLoadMs = performance.now() - textureStartedAt;
          }
        }

        env.wake();
      },
      undefined,
      () => {
        if (entry) entry.failed = true;
      },
    );

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    entry = { texture, loaded: false, failed: false };
    textures.set(url, entry);

    return entry;
  }

  /**
   * A poster decoded on an earlier visit is drawn from the first frame. The
   * load `ensureTexture` starts still runs and replaces it when it lands.
   */
  function seedPoster(url: string, image: HTMLImageElement): void {
    const entry = ensureTexture(url);
    entry.texture.image = image;
    entry.texture.needsUpdate = true;
    entry.loaded = true;
  }

  /** The decoded images only, never textures: these outlive the scene. */
  function loadedPosters(): Map<string, HTMLImageElement> {
    const posters = new Map<string, HTMLImageElement>();
    for (const [url, entry] of textures) {
      if (entry.loaded) {
        posters.set(url, entry.texture.image as HTMLImageElement);
      }
    }
    return posters;
  }

  function applyPosterTexture(itemIndex: number): void {
    const poster = textures.get(
      items[itemIndex] ? textureUrl(items[itemIndex].media) : "",
    );

    for (const plane of env.planes()) {
      if (plane.itemIndex !== itemIndex || !plane.isVideo || !poster) {
        continue;
      }

      plane.material.uniforms.uTexture.value = poster.texture;
      plane.material.uniforms.uDecodeVideo.value = 0;
      plane.loaded = poster.loaded;
    }
  }

  /** Last-resort fill when neither the warm focus nor the 480p is ready. */
  function applyPosterToPlane(plane: Plane): void {
    const media = items[plane.itemIndex]?.media;
    if (!media || media.kind !== "video") return;

    const poster = textures.get(textureUrl(media));
    if (!poster) return;

    plane.material.uniforms.uTexture.value = poster.texture;
    plane.material.uniforms.uDecodeVideo.value = 0;
    plane.loaded = poster.loaded;
    if (perfEnabled) {
      markPerf("poster-swap", {
        index: plane.itemIndex,
        width: media.width,
        height: media.height,
      });
    }
  }

  return {
    ensure: ensureTexture,
    seedPoster,
    loadedPosters,
    get: (url: string): TextureEntry | undefined => textures.get(url),
    applyPosterTexture,
    applyPosterToPlane,
    count: (): number => textures.size,
    loadedCount(): number {
      let loaded = 0;
      for (const texture of textures.values()) {
        if (texture.loaded) loaded += 1;
      }
      return loaded;
    },
    loadMs: (): number | null => textureLoadMs,
    startedAt: textureStartedAt,
    dispose(): void {
      for (const entry of textures.values()) {
        entry.texture.dispose();
      }
    },
  };
}
