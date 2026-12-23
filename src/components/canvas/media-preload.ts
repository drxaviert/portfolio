import { fullResSource } from "@/lib/media-types";
import type { CanvasItem } from "./infinite-canvas";

/** Warm copies of the media an open is likely to need (pf-h2p.59). */

/** Hovering across the grid must not start 88 downloads. */
const MAX_PRELOADS = 6;

export function createPreloads(items: CanvasItem[], videoHost: HTMLElement) {
  const preloaded = new Map<
    string,
    {
      elements: (HTMLVideoElement | HTMLImageElement)[];
      ready: Promise<boolean>;
    }
  >();
  /** Keep the hovered video's preload entry alive while it is warm. */
  let focusWarmKey: string | null = null;

  function cancelPreload(entry: {
    elements: (HTMLVideoElement | HTMLImageElement)[];
  }): void {
    for (const element of entry.elements) {
      if (element instanceof HTMLVideoElement) {
        element.pause();
        element.removeAttribute("src");
        element.load();
        element.remove();
      } else {
        element.src = "";
      }
    }
  }

  function trimPreloads(keepKey: string): void {
    while (preloaded.size > MAX_PRELOADS) {
      let removed = false;
      for (const [key, entry] of preloaded) {
        if (key === keepKey || key === focusWarmKey) continue;
        preloaded.delete(key);
        cancelPreload(entry);
        removed = true;
        break;
      }
      if (!removed) break;
    }
  }

  function preloadItem(itemIndex: number): Promise<boolean> {
    const media = items[itemIndex]?.media;
    if (!media) return Promise.resolve(false);

    if (media.kind === "video") {
      const key = `video:${media.id}`;
      const existing = preloaded.get(key);
      if (existing) return existing.ready;

      const video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = "anonymous";
      video.preload = "auto";
      video.src = media.mp4.url;
      video.setAttribute("aria-hidden", "true");
      videoHost.appendChild(video);
      // A preload element with a 0x0 layout uploads a black WebGL frame.
      // Give it the intrinsic size before any texture is created from it.
      const sizeVideo = () => {
        if (video.videoWidth > 0) {
          video.width = video.videoWidth;
          video.height = video.videoHeight;
        }
      };
      video.addEventListener("loadedmetadata", sizeVideo, { once: true });

      const ready = new Promise<boolean>((resolve) => {
        let done = false;
        let timer = 0;
        const finish = (ok: boolean) => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          video.removeEventListener("loadeddata", onReady);
          video.removeEventListener("canplay", onReady);
          video.removeEventListener("error", onError);
          resolve(ok);
        };
        const onReady = () => finish(true);
        const onError = () => finish(false);
        timer = window.setTimeout(() => finish(video.readyState >= 2), 2500);

        video.addEventListener("loadeddata", onReady);
        video.addEventListener("canplay", onReady);
        video.addEventListener("error", onError);
      });

      preloaded.set(key, { elements: [video], ready });
      trimPreloads(key);
      return ready;
    }

    // Warm exactly the file the opened MediaImage (fullRes) will draw.
    const top = fullResSource(media.sources);
    if (!top) return Promise.resolve(false);
    const sources = [top];

    const key = `image:${media.id}`;
    const existing = preloaded.get(key);
    if (existing) return existing.ready;

    const images = sources.map((source) => {
      const image = new Image();
      image.decoding = "async";
      image.src = source.url;
      return image;
    });

    const ready = Promise.all(
      images.map((image) =>
        image.decode().then(
          () => true,
          () => false,
        ),
      ),
    ).then((results) => results.some(Boolean));

    preloaded.set(key, { elements: images, ready });
    trimPreloads(key);
    return ready;
  }

  return {
    preload: preloadItem,
    get: (key: string) => preloaded.get(key),
    keepWarm(key: string): void {
      focusWarmKey = key;
    },
    drop(key: string): void {
      const preload = preloaded.get(key);
      if (preload) {
        preloaded.delete(key);
        cancelPreload(preload);
      }
      if (focusWarmKey === key) focusWarmKey = null;
    },
    cancelAll(): void {
      for (const entry of preloaded.values()) cancelPreload(entry);
      preloaded.clear();
    },
  };
}
