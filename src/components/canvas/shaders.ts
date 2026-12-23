/**
 * GLSL for the drag canvas: the tile plane, the full-screen lens and the two
 * edge-blur passes. Strings only; infinite-canvas.tsx builds the materials.
 */
import { EDGE_MASK_GLSL } from "./edge-blur";

export const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTexture;
  uniform vec2 uImageSizes;
  uniform vec2 uPlaneSizes;
  /** The point the crop keeps, in uv (media-focal.ts); 0.5, 0.5 is the centre. */
  uniform vec2 uFocal;
  uniform vec2 uParallax;
  uniform float uZoom;
  uniform float uZoomFactor;
  uniform float uGray;
  uniform float uOpacity;
  /**
   * Video frames are uploaded as straight RGBA, not SRGB8_ALPHA8 (three forces
   * a linear transfer for video textures), so their sRGB values must be
   * decoded here. Images are hardware-decoded, so they must skip this.
   */
  uniform float uDecodeVideo;

  varying vec2 vUv;

  void main() {
    vec2 planeSize = max(uPlaneSizes, vec2(0.0001));
    vec2 imageSize = max(uImageSizes, vec2(0.0001));
    float planeAspect = planeSize.x / planeSize.y;
    float imageAspect = imageSize.x / imageSize.y;

    // Cover: show the sub-rectangle of the image with the plane's ratio.
    vec2 scale = vec2(1.0);
    if (planeAspect > imageAspect) scale.y = imageAspect / planeAspect;
    else scale.x = planeAspect / imageAspect;

    vec2 uv = (vUv - 0.5) * scale + 0.5 + (uFocal - 0.5) * (1.0 - scale);
    uv = (uv - 0.5) / (uZoom * uZoomFactor) + 0.5;
    uv += uParallax;

    vec4 texel = texture2D(uTexture, uv);

    if (uDecodeVideo > 0.5) {
      texel = sRGBTransferEOTF(texel);
    }

    // Grayscale in linear light, matching the decode above.
    float luma = dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722));
    texel.rgb = mix(texel.rgb, vec3(luma), uGray);

    // Analytic 1px edge coverage for high-DPI targets without MSAA, so the
    // slow breath does not make the quad edge hop whole pixels. The lens pass
    // then filters the already-antialiased edge linearly.
    vec2 edge = min(vUv, 1.0 - vUv);
    vec2 edgeStep = max(fwidth(vUv), vec2(0.00001));
    float edgeAlpha =
      smoothstep(0.0, 1.0, edge.x / edgeStep.x) *
      smoothstep(0.0, 1.0, edge.y / edgeStep.y);

    float alpha = uOpacity * edgeAlpha;

    // Linear premultiplied for the render target; the lens pass does the one
    // sRGB encode when it draws to the canvas.
    gl_FragColor = vec4(texel.rgb * alpha, alpha);
  }
`;

export const POST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Full-screen globe lens. Reads the linear premultiplied scene target, samples
 * it through the barrel map, then encodes once into sRGB when it draws to the
 * canvas. The vignette fades to the page background by lowering alpha.
 *
 * When the edge blur is on, this pass renders into a linear screen target and
 * the composite pass below does the sRGB encode plus the edge mix. The same
 * shader still draws straight to the canvas for `?edgeblur=off`.
 */
export const POST_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uScene;
  uniform float uStrength;
  uniform float uVignette;
  uniform float uAspect;
  uniform float uSourceScale;

  varying vec2 vUv;

  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float rMax = length(vec2(uAspect, 1.0));
    float r = length(vec2(q.x * uAspect, q.y)) / rMax;
    float f = 1.0 + uStrength * r * r;
    vec2 t = q * uSourceScale * f;
    vec2 uv = 0.5 + t * 0.5;

    vec4 c = texture2D(uScene, uv);
    vec3 linear = c.a > 0.0001 ? c.rgb / c.a : c.rgb;

    gl_FragColor = vec4(linear, c.a);

    #include <colorspace_fragment>

    // Premultiplied for the canvas / the linear screen target.
    gl_FragColor.rgb *= gl_FragColor.a;

    float edge = smoothstep(0.72, 1.05, r);
    gl_FragColor *= 1.0 - uVignette * edge;
  }
`;

/**
 * The horizontal half of the separable edge blur, at half resolution. Each
 * bilinear read of the full-resolution screen target also averages the 2x2
 * block, so this pass doubles as the downsample. The screen-space edge mask
 * scales the radius per fragment; the composite below finishes the vertical
 * half against the same mask.
 */
export const EDGE_H_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSource;
  uniform vec2 uTexel;
  uniform float uRadius;
  uniform vec2 uEdgeDepth;
  uniform float uWeights[7];

  varying vec2 vUv;
  ${EDGE_MASK_GLSL}
  void main() {
    float edge = edgeMask(vUv, uEdgeDepth);

    float radius = uRadius * edge;
    vec4 sum = texture2D(uSource, vUv) * uWeights[0];
    float total = uWeights[0];

    for (int i = 1; i <= 6; i += 1) {
      float offset = float(i) / 6.0;
      vec2 d = vec2(uTexel.x, 0.0) * radius * offset;
      vec4 a = texture2D(uSource, vUv + d);
      vec4 b = texture2D(uSource, vUv - d);
      float weight = uWeights[i];
      sum += (a + b) * weight;
      total += 2.0 * weight;
    }

    gl_FragColor = sum / total;
  }
`;

/**
 * The edge composite, used only when the effect is on. It reads the linear
 * screen target (lens applied, premultiplied) and the horizontal half of the
 * separable blur, applies the vertical half in this draw, mixes by the
 * screen-space edge mask, adds the theme tint, then does the one sRGB encode
 * and the vignette on the way to the canvas.
 *
 * The mask is EDGE_MASK_GLSL, the shared source of `edgeBlurMask()` in
 * edge-blur.ts, which tests pin.
 */
export const COMPOSITE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uScene;
  uniform sampler2D uEdgeScene;
  uniform vec2 uEdgeTexel;
  uniform float uEdgeRadius;
  uniform float uWeights[7];
  uniform vec2 uEdgeDepth;
  uniform float uEdgeAmount;
  uniform vec3 uEdgeTint;
  uniform float uEdgeTintStrength;
  uniform float uVignette;
  uniform float uAspect;

  varying vec2 vUv;
  ${EDGE_MASK_GLSL}
  void main() {
    float edge = edgeMask(vUv, uEdgeDepth) * uEdgeAmount;

    vec4 sharp = texture2D(uScene, vUv);
    vec4 c = sharp;

    if (edge > 0.0) {
      // The horizontal pass already ran at half resolution; finish the
      // separable Gaussian here with seven mirrored vertical taps.
      float radius = uEdgeRadius * edge;
      vec4 sum = texture2D(uEdgeScene, vUv) * uWeights[0];
      float total = uWeights[0];

      for (int i = 1; i <= 6; i += 1) {
        float offset = float(i) / 6.0;
        vec2 d = vec2(0.0, uEdgeTexel.y) * radius * offset;
        vec4 a = texture2D(uEdgeScene, vUv + d);
        vec4 b = texture2D(uEdgeScene, vUv - d);
        float weight = uWeights[i];
        sum += (a + b) * weight;
        total += 2.0 * weight;
      }

      c = mix(sharp, sum / total, edge);
    }

    vec3 linear = c.a > 0.0001 ? c.rgb / c.a : c.rgb;
    linear = mix(linear, uEdgeTint, uEdgeTintStrength * edge);

    gl_FragColor = vec4(linear, c.a);

    #include <colorspace_fragment>

    // Premultiplied sRGB for the premultiplied canvas.
    gl_FragColor.rgb *= gl_FragColor.a;

    vec2 q = vUv * 2.0 - 1.0;
    float r =
      length(vec2(q.x * uAspect, q.y)) / length(vec2(uAspect, 1.0));
    gl_FragColor *= 1.0 - uVignette * smoothstep(0.72, 1.05, r);
  }
`;
