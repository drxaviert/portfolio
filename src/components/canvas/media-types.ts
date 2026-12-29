import type * as THREE from "three";
import type { CanvasItem } from "./infinite-canvas";
import type { HoverTween } from "./hover";
import type { TransitionPhase } from "./transition";

/** Shapes shared by the canvas effect and its media modules (pf-h2p.59). */

/**
 * What the media modules read from and call back into the canvas effect. The
 * getters return the effect's live variables, so nothing is copied per frame.
 */
export type MediaEnv = {
  items: CanvasItem[];
  renderer: THREE.WebGLRenderer;
  loader: THREE.TextureLoader;
  planes(): readonly Plane[];
  transition(): Readonly<CanvasTransition>;
  disposed(): boolean;
  wake(): void;
  renderScene(): void;
  updateDebug(): void;
};

/** The video side also needs the frame's viewport and pan state. */
export type VideoEnv = MediaEnv & {
  camera: THREE.PerspectiveCamera;
  width(): number;
  height(): number;
  paused(): boolean;
  introVideos(): boolean;
  panSpeed(): number;
  panIsDragging(): boolean;
  onVideoUpload(uploads: number): void;
};

/** The media fields of window.__canvasProto. */
export type MediaDebug = {
  texturesLoaded: number;
  texturesTotal: number;
  textureLoadMs: number | null;
  videosPlaying: number;
  videoEntries: number;
  videoTextures: number;
  videoPlanesBound: number;
  videoUploads: number;
  focusVideo: {
    index: number;
    ready: boolean;
    playing: boolean;
    width: number;
    height: number;
    warmMs: number | null;
    warmAt: number;
    currentTime: number;
    bound: boolean;
    version: number;
    src: string;
  } | null;
  /** Live hi-res image textures, to prove they are released. */
  focusTextures: number;
};

export type TextureEntry = {
  texture: THREE.Texture;
  loaded: boolean;
  failed: boolean;
};

export type Plane = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  itemIndex: number;
  col: number;
  row: number;
  /** Staggered start for the intro opacity, 500-1250ms. */
  opacityDelay: number;
  /** Cell centre in screen px relative to the viewport centre, before scroll. */
  baseX: number;
  baseY: number;
  /** The resting tile size, before the idle breath scale. */
  tileWidth: number;
  tileHeight: number;
  /** Pointer hover lift, 0-1, retargeted from its current value. */
  hover: HoverTween;
  hoverLevel: number;
  textureUrl: string;
  isVideo: boolean;
  loaded: boolean;
  opacity: number;
  /** Grey and opacity when the exit started; the exit holds / fades these. */
  exitFromGray?: number;
  exitFromOpacity?: number;
  /** This tile's exit start, ms; off-screen copies start at once. */
  exitDelay?: number;
};

export type CanvasTransition = {
  phase: TransitionPhase;
  startedAt: number;
  /** The item being opened or stepped to. */
  index: number;
  /** The plane that grows on open. */
  plane: Plane | null;
  /** The plane the close lands on (may differ after stepping). */
  target: Plane | null;
  fromScrollX: number;
  fromScrollY: number;
  toScrollX: number;
  toScrollY: number;
  fromCameraZ: number;
  tileWidth: number;
  tileHeight: number;
  /** The tile's resting size (no hover/breath), which the close lands on. */
  restWidth: number;
  restHeight: number;
  focusWidth: number;
  focusHeight: number;
  /** How far the opened picture's middle is below the canvas's own, px. */
  focusY: number;
  /** The grow is done and the viewer is preparing its first decoded frame. */
  waitingForViewer: boolean;
  /** The close target is at the focus and synced; the timeline has started. */
  prepared: boolean;
  /** The DOM viewer owns the zoom; the canvas only fades the other planes. */
  viewerOwned: boolean;
};

export type VideoEntry = {
  element: HTMLVideoElement;
  texture: THREE.Texture | null;
  ready: boolean;
  playing: boolean;
  failed: boolean;
  /** The video texture is bound to the planes (not just loaded). */
  bound: boolean;
  /** performance.now of the last manual upload. */
  lastUpload: number;
  /** Pending requestVideoFrameCallback, if the browser has it. */
  frameRequest: number | null;
};

/**
 * A full-res video frame warmed from the hover preload. The texture is uploaded
 * before the open, so the glide can show the full-res frame without paying the
 * first upload. The element is paused through the glide and plays at open-ready.
 */
export type FocusVideoEntry = {
  index: number;
  element: HTMLVideoElement;
  texture: THREE.Texture;
  ready: boolean;
  playing: boolean;
  lastUpload: number;
  frameRequest: number | null;
  /** Pending seek fallback while the paused preload settles on a time. */
  seekTimer: number;
  /** Pending warm texture upload (idle/rAF). */
  upload: { id: number; idle: boolean } | null;
  /** Measured warm upload duration, for the dev probe. */
  warmMs: number | null;
  warmAt: number;
};
