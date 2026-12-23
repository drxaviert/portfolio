import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Box } from "@/components/work/morph";
import { LENS, lensProject, lensUnproject } from "./lens";
import { projectPlaneRect } from "./projection";

/**
 * The two functions infinite-canvas.tsx had before they became one
 * (pf-h2p.59), kept verbatim in their maths as the reference.
 */
function reference(
  mesh: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number,
  lens: number | null,
): Box {
  const corner = new THREE.Vector3();
  const projected = new THREE.Vector3();
  camera.updateMatrixWorld();
  mesh.updateMatrixWorld();

  const aspect = width / Math.max(1, height);
  const xs: number[] = [];
  const ys: number[] = [];

  for (const [x, y] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ]) {
    corner.set(x, y, 0);
    mesh.localToWorld(corner);
    projected.copy(corner).project(camera);

    const screen =
      lens === null
        ? projected
        : lensUnproject(
            projected.x * LENS.sourceScale,
            projected.y * LENS.sourceScale,
            lens,
            aspect,
          );
    xs.push((screen.x * 0.5 + 0.5) * width);
    ys.push((-screen.y * 0.5 + 0.5) * height);
  }

  const left = Math.min(...xs);
  const top = Math.min(...ys);

  return {
    left,
    top,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
  };
}

function scene(width: number, height: number, cameraZ: number) {
  const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000);
  camera.position.set(0, 0, cameraZ);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();

  return camera;
}

function plane(x: number, y: number, w: number, h: number) {
  const mesh = new THREE.Object3D();
  mesh.position.set(x, y, 0);
  mesh.scale.set(w, h, 1);

  return mesh;
}

describe("projectPlaneRect", () => {
  it("matches the previous flat and warped maths over a broad sweep", () => {
    const viewports = [
      [1440, 900],
      [390, 844],
      [412, 915],
      [2560, 1080],
      [700, 900],
    ];
    const strengths = [null, 0, 0.05, 0.23, 0.373, 0.5, 0.9, -0.2];
    const offsets = [-2400, -610, -97.3, 0, 41.7, 388, 1900];
    let cases = 0;
    let mismatches = 0;

    for (const [width, height] of viewports) {
      for (const cameraZ of [475, 500, 612.5]) {
        const camera = scene(width, height, cameraZ);

        for (const x of offsets) {
          for (const y of offsets) {
            for (const [w, h] of [
              [72, 90],
              [1234, 694],
            ]) {
              const mesh = plane(x, y, w, h);

              for (const strength of strengths) {
                const got = projectPlaneRect(
                  mesh,
                  camera,
                  width,
                  height,
                  strength,
                );
                const want = reference(mesh, camera, width, height, strength);
                cases += 1;
                if (
                  !Object.is(got.left, want.left) ||
                  !Object.is(got.top, want.top) ||
                  !Object.is(got.width, want.width) ||
                  !Object.is(got.height, want.height)
                ) {
                  mismatches += 1;
                }
              }
            }
          }
        }
      }
    }

    expect(cases).toBe(5 * 3 * 7 * 7 * 2 * 8);
    expect(mismatches).toBe(0);
  });

  it("centres a centred plane and sizes it by the camera distance", () => {
    const camera = scene(1000, 500, 500);
    const rect = projectPlaneRect(plane(0, 0, 100, 50), camera, 1000, 500);
    // px per world unit at z=0 for a 50 degree vertical fov.
    const scale = 500 / (2 * 500 * Math.tan((25 * Math.PI) / 180));

    expect(rect.width).toBeCloseTo(100 * scale, 6);
    expect(rect.height).toBeCloseTo(50 * scale, 6);
    expect(rect.left + rect.width / 2).toBeCloseTo(500, 6);
    expect(rect.top + rect.height / 2).toBeCloseTo(250, 6);
  });

  it("inverts the lens at each corner", () => {
    const [width, height] = [1440, 900];
    const camera = scene(width, height, 500);
    const mesh = plane(220, 130, 80, 100);
    const flat = projectPlaneRect(mesh, camera, width, height);
    const warped = projectPlaneRect(mesh, camera, width, height, 0.23);
    // The top-right corner is the farthest out in x and y.
    const back = lensProject(
      ((warped.left + warped.width) / width) * 2 - 1,
      1 - (warped.top / height) * 2,
      0.23,
      width / height,
    );

    expect(warped.left + warped.width).toBeLessThan(flat.left + flat.width);
    expect(back.x).toBeCloseTo(
      (((flat.left + flat.width) / width) * 2 - 1) * LENS.sourceScale,
      1,
    );
  });
});
