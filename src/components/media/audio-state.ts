/**
 * One volume and mute state for every case-study clip that plays sound, so the
 * lightbox copy opens exactly as the inline clip sounds and a change in either
 * carries to the other. Plain module state: it only matters on the client.
 *
 * Every clip with controls starts muted. An unmute lasts while any sound clip
 * is mounted; when the last one leaves, the next one starts muted again.
 */
const shared = { muted: true, volume: 1 };
const players = new Set<HTMLVideoElement>();

export function readAudio(): { muted: boolean; volume: number } {
  return { ...shared };
}

/** Apply the shared state to a clip and keep it in step until released. */
export function joinAudio(video: HTMLVideoElement): () => void {
  video.volume = shared.volume;
  video.muted = shared.muted;
  players.add(video);

  const onVolumeChange = () => {
    shared.muted = video.muted;
    shared.volume = video.volume;
    for (const other of players) {
      if (other === video) continue;
      if (other.muted !== shared.muted) other.muted = shared.muted;
      if (other.volume !== shared.volume) other.volume = shared.volume;
    }
  };

  video.addEventListener("volumechange", onVolumeChange);
  return () => {
    video.removeEventListener("volumechange", onVolumeChange);
    players.delete(video);
    if (players.size === 0) shared.muted = true;
  };
}

const inline = new Set<HTMLVideoElement>();

/** Only one inline clip may play sound: starting one pauses the rest. */
export function claimSound(video: HTMLVideoElement): () => void {
  inline.add(video);
  const onPlay = () => {
    for (const other of inline) if (other !== video) other.pause();
  };
  video.addEventListener("play", onPlay);
  return () => {
    video.removeEventListener("play", onPlay);
    inline.delete(video);
  };
}

/** Every inline clip stops: the lightbox has stepped to a clip with sound. */
export function pauseInline(): void {
  for (const video of inline) video.pause();
}

let lightboxes = 0;
const resumers = new Set<() => void>();

/** True while a lightbox has the sound: the inline clips stay down. */
export function lightboxOpen(): boolean {
  return lightboxes > 0;
}

/**
 * A lightbox sound clip is mounted, or was and its lightbox is still open.
 * Releasing it lets every inline clip re-check whether it should play, since the
 * zoom hand-off paused the thumbnail.
 */
export function openLightbox(): () => void {
  lightboxes += 1;
  return () => {
    lightboxes -= 1;
    if (lightboxes === 0) for (const resume of resumers) resume();
  };
}

/** An inline clip's "re-check play" callback, run when the lightbox closes. */
export function onLightboxClosed(resume: () => void): () => void {
  resumers.add(resume);
  return () => {
    resumers.delete(resume);
  };
}
