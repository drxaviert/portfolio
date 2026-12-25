import type { MutableRefObject, RefObject } from "react";
import type * as THREE from "three";
import type { Box } from "@/components/work/morph";
import type { CanvasItem, LensSettings } from "./infinite-canvas";
import { INTRO_GAP } from "./grid";
import { INTRO } from "./intro";
import type { CanvasTransition, MediaDebug, Plane } from "./media-types";
import type { TransitionPhase } from "./transition";

/**
 * The dev-only `window.__canvasProto` snapshot that traces and the
 * characterization script read (pf-h2p.59). Every live value arrives as a
 * getter, so nothing here holds a stale copy. In production `debug` is null
 * and `update` returns at once.
 */

export type CanvasDebug = MediaDebug & {
  mode: "webgl";
  planes: number;
  drawCalls: number;
  textures: number;
  cameraZ: number;
  panSpeed: number;
  introEnded: boolean;
  introMs: number;
  gap: number;
  gray: number;
  introZoom: number;
  /** The running exit: clock, length, tiles fading in place, brightest tile. */
  exit?: { ms: number; endMs: number; tiles: number; maxOpacity: number };
  /** Leaving with the tile open: clock, focused plane, the rest (hidden). */
  openLeave?: { ms: number; focused: number; others: number };
  lens: "flat" | "globe";
  lensApplied: number;
  lensTarget: number;
  rtWidth: number;
  rtHeight: number;
  rtSamples: number;
  edgeBlur: boolean;
  edgeBlurAmount: number;
  edgeBlurRadius: number;
  edgeBlurDepth: number;
  rects: {
    index: number;
    id: string;
    left: number;
    top: number;
    width: number;
    height: number;
  }[];
  breathActive: boolean;
  breathAmplitude: number;
  breathIdleMs: number;
  breathSample: number;
  renderedFrames: number;
  hoverIndex: number;
  hoverLevel: number;
  transition: TransitionPhase;
  transitionMs: number;
  waitingForViewer: boolean;
  prepared: boolean;
  viewerOwned: boolean;
  targetWidth: number;
  targetHeight: number;
  targetOpacity: number;
  targetZoom: number;
  scroll: { x: number; y: number };
  /** The in-flight transition's scroll path and plane base (dev tracing). */
  openScroll: { x: number; y: number } | null;
  openTarget: { x: number; y: number } | null;
  openBase: { x: number; y: number } | null;
  openRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
  /** Wrap half-periods, so a trace can compare equivalent scroll targets. */
  half: { x: number; y: number };
  dragging: boolean;
  hidden: boolean;
};

export type DebugSource = {
  items: CanvasItem[];
  planes: () => Plane[];
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  renderTarget: THREE.WebGLRenderTarget;
  compositeMaterial: THREE.ShaderMaterial | null;
  edgeDepth: THREE.Vector2;
  edgeBlurEnabled: boolean;
  edgeAmount: () => number;
  lensRef: RefObject<LensSettings>;
  lensApplied: () => number;
  lensWanted: () => number;
  scrollRef: MutableRefObject<{ x: number; y: number }>;
  panSpeed: () => number;
  panIsDragging: () => boolean;
  pitchX: () => number;
  baseWidth: () => number;
  halfX: () => number;
  halfY: () => number;
  introEnded: () => boolean;
  introElapsed: () => number;
  introGray: () => number;
  introZoom: () => number;
  exit: () => { elapsed: number; endMs: number; tiles: number } | null;
  openLeave: () => { startedAt: number } | null;
  transition: () => CanvasTransition;
  breathActive: () => boolean;
  breathAmplitude: () => number;
  breathIdleMs: () => number;
  breathSample: () => number;
  hoveredPlane: () => Plane | null;
  renderedFrames: () => number;
  hiddenPlane: () => Plane | null;
  projectPlaneWarped: (plane: Plane) => Box;
  writeMediaDebug: (debug: MediaDebug, openPlane: Plane | null) => void;
};

export function createDebugSnapshot(env: DebugSource) {
  const debug: CanvasDebug | null =
    process.env.NODE_ENV === "production"
      ? null
      : {
          mode: "webgl",
          planes: 0,
          drawCalls: 0,
          textures: 0,
          texturesLoaded: 0,
          texturesTotal: 0,
          textureLoadMs: null,
          cameraZ: INTRO.cameraToZ,
          panSpeed: 0,
          introEnded: false,
          introMs: -1,
          gap: INTRO_GAP,
          gray: 1,
          introZoom: INTRO.zoomFrom,
          lens: "flat",
          lensApplied: 0,
          lensTarget: 0,
          rtWidth: 0,
          rtHeight: 0,
          rtSamples: 0,
          edgeBlur: env.edgeBlurEnabled,
          edgeBlurAmount: env.edgeAmount(),
          edgeBlurRadius: 0,
          edgeBlurDepth: 0,
          rects: [],
          breathActive: false,
          breathAmplitude: 0,
          breathIdleMs: 0,
          breathSample: 1,
          renderedFrames: 0,
          hoverIndex: -1,
          hoverLevel: 0,
          transition: "idle",
          transitionMs: 0,
          waitingForViewer: false,
          prepared: false,
          viewerOwned: false,
          targetWidth: 0,
          targetHeight: 0,
          targetOpacity: 0,
          targetZoom: 1,
          scroll: { x: 0, y: 0 },
          openScroll: null,
          openTarget: null,
          openBase: null,
          openRect: null,
          half: { x: 0, y: 0 },
          dragging: false,
          hidden: false,
          videosPlaying: 0,
          videoEntries: 0,
          videoTextures: 0,
          videoPlanesBound: 0,
          videoUploads: 0,
          focusVideo: null,
          focusTextures: 0,
        };

  if (debug) {
    (window as Window & { __canvasProto?: CanvasDebug }).__canvasProto = debug;
    // Dev-only: scripts/capture-canvas-loop.mjs sets the pan offset directly,
    // frame by frame, instead of synthesising pointer events.
    (
      window as Window & {
        __canvasSetScroll?: (x: number, y: number) => void;
      }
    ).__canvasSetScroll = (x, y) => {
      env.scrollRef.current.x = x;
      env.scrollRef.current.y = y;
    };
  }

  function update(): void {
    if (!debug) return;

    const planes = env.planes();
    const exit = env.exit();
    const openLeave = env.openLeave();
    const transition = env.transition();
    const hiddenPlane = env.hiddenPlane();
    const hoveredPlane = env.hoveredPlane();
    const pitchX = env.pitchX();
    const lensApplied = env.lensApplied();

    debug.planes = planes.length;
    debug.drawCalls = env.renderer.info.render.calls;
    debug.textures = env.renderer.info.memory.textures;
    debug.cameraZ = env.camera.position.z;
    debug.panSpeed = Number(env.panSpeed().toFixed(2));
    debug.introEnded = env.introEnded();
    debug.introMs = Math.round(env.introElapsed());
    debug.gap = Number(
      pitchX ? (pitchX - env.baseWidth()).toFixed(1) : INTRO_GAP,
    );
    debug.gray = Number(env.introGray().toFixed(3));
    debug.introZoom = Number(env.introZoom().toFixed(3));
    debug.exit = exit
      ? {
          ms: Math.round(exit.elapsed),
          endMs: exit.endMs,
          tiles: exit.tiles,
          maxOpacity: Number(
            Math.max(0, ...planes.map((plane) => plane.opacity)).toFixed(3),
          ),
        }
      : undefined;
    debug.openLeave = openLeave
      ? {
          ms: Math.round(performance.now() - openLeave.startedAt),
          focused: Number((transition.plane?.opacity ?? -1).toFixed(3)),
          others: Number(
            Math.max(
              0,
              ...planes
                .filter((plane) => plane !== transition.plane)
                .map((plane) => plane.opacity),
            ).toFixed(3),
          ),
        }
      : undefined;
    debug.lens = env.lensRef.current.mode;
    debug.lensApplied = Number(lensApplied.toFixed(3));
    debug.lensTarget = Number(env.lensWanted().toFixed(3));
    debug.rtWidth = env.renderTarget.width;
    debug.rtHeight = env.renderTarget.height;
    debug.rtSamples = env.renderTarget.samples;
    debug.edgeBlur = env.edgeBlurEnabled;
    debug.edgeBlurAmount = Number(env.edgeAmount().toFixed(3));
    debug.edgeBlurRadius = Number(
      (env.compositeMaterial?.uniforms.uEdgeRadius.value ?? 0).toFixed(2),
    );
    debug.edgeBlurDepth = Number(env.edgeDepth.x.toFixed(4));
    debug.rects = planes
      .filter((plane) => plane.mesh.visible && plane.opacity > 0.5)
      .map((plane) => {
        const rect = env.projectPlaneWarped(plane);

        return {
          index: plane.itemIndex,
          id: env.items[plane.itemIndex]?.media.id ?? "",
          left: Number(rect.left.toFixed(1)),
          top: Number(rect.top.toFixed(1)),
          width: Number(rect.width.toFixed(1)),
          height: Number(rect.height.toFixed(1)),
        };
      });
    debug.breathActive = env.breathActive();
    debug.breathAmplitude = Number(env.breathAmplitude().toFixed(4));
    debug.breathIdleMs = Math.round(env.breathIdleMs());
    debug.breathSample = Number(env.breathSample().toFixed(6));
    debug.renderedFrames = env.renderedFrames();
    debug.hoverIndex = hoveredPlane ? hoveredPlane.itemIndex : -1;
    debug.hoverLevel = hoveredPlane
      ? Number(hoveredPlane.hoverLevel.toFixed(3))
      : 0;
    debug.transition = transition.phase;
    debug.transitionMs =
      transition.phase === "idle"
        ? 0
        : Math.round(performance.now() - transition.startedAt);
    debug.waitingForViewer = transition.waitingForViewer;
    debug.prepared = transition.prepared;
    debug.viewerOwned = transition.viewerOwned;

    const target = transition.target ?? transition.plane;
    debug.targetWidth = target ? Number(target.mesh.scale.x.toFixed(1)) : 0;
    debug.targetHeight = target ? Number(target.mesh.scale.y.toFixed(1)) : 0;
    debug.targetOpacity = target ? Number(target.opacity.toFixed(3)) : 0;
    debug.targetZoom = target
      ? Number(target.material.uniforms.uZoom.value.toFixed(3))
      : 1;
    debug.scroll.x = env.scrollRef.current.x;
    debug.scroll.y = env.scrollRef.current.y;
    debug.half.x = env.halfX();
    debug.half.y = env.halfY();

    const opened = transition.phase === "idle" ? null : transition.plane;
    debug.openScroll =
      transition.phase === "idle"
        ? null
        : { x: transition.fromScrollX, y: transition.fromScrollY };
    debug.openTarget =
      transition.phase === "idle"
        ? null
        : { x: transition.toScrollX, y: transition.toScrollY };
    debug.openBase = opened ? { x: opened.baseX, y: opened.baseY } : null;
    debug.openRect = opened ? env.projectPlaneWarped(opened) : null;
    debug.dragging = env.panIsDragging();
    debug.hidden = hiddenPlane !== null;
    env.writeMediaDebug(debug, transition.plane);
  }

  return { debug, update };
}
