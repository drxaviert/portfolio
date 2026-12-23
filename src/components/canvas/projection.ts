/**
 * Where a tile's quad lands on screen, in canvas (host-local) px.
 *
 * One core for both views of a plane: flat, as the scene camera sees it (the
 * focus rects), and through the globe lens, as the post pass draws it (hit
 * rects, the FLIP source, close targets).
 */
import * as THREE from "three";
import type { Box } from "@/components/work/morph";
import { LENS, lensUnproject } from "./lens";

/** The corners of the unit plane geometry every tile uses. */
const CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
] as const;

/** Scratch vector: this runs for every visible plane, so no allocation. */
const corner = new THREE.Vector3();

/**
 * The screen bounding box of a unit plane under `mesh`'s transform.
 *
 * `lensStrength` null is the flat view. A number bends each corner through the
 * inverse of the lens at that strength; 0 still goes through the inverse, which
 * is not the same as null far outside the viewport.
 */
export function projectPlaneRect(
  mesh: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number,
  lensStrength: number | null = null,
): Box {
  camera.updateMatrixWorld();
  mesh.updateMatrixWorld();

  const aspect = width / Math.max(1, height);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [x, y] of CORNERS) {
    corner.set(x, y, 0);
    mesh.localToWorld(corner);
    corner.project(camera);

    let ndcX = corner.x;
    let ndcY = corner.y;

    if (lensStrength !== null) {
      // The render target is 1.6x wider than the viewport, so the plane's
      // camera NDC must be scaled into render-target NDC before inverting
      // the lens. Passing camera NDC here shifts every rect away from the
      // tile the pointer actually hit.
      const screen = lensUnproject(
        ndcX * LENS.sourceScale,
        ndcY * LENS.sourceScale,
        lensStrength,
        aspect,
      );
      ndcX = screen.x;
      ndcY = screen.y;
    }

    const screenX = (ndcX * 0.5 + 0.5) * width;
    const screenY = (-ndcY * 0.5 + 0.5) * height;

    minX = Math.min(minX, screenX);
    minY = Math.min(minY, screenY);
    maxX = Math.max(maxX, screenX);
    maxY = Math.max(maxY, screenY);
  }

  return {
    left: minX,
    top: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}
