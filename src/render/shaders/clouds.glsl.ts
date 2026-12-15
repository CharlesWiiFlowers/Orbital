import { NOISE_GLSL } from './noise.glsl';

/**
 * Instanced billboards. Billboarding happens in galaxy-local space using camera basis vectors so
 * the noise is sampled from a stable 3D field: as you orbit, the slice changes and clouds read as volumes.
 */
export const CLOUD_VERTEX = /* glsl */ `
attribute vec3 iCenter;
attribute float iScale;
attribute vec3 iColorA;
attribute vec3 iColorB;
attribute float iIntensity;
attribute float iSeed;
attribute float iStretch;

uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamPosLocal;
uniform vec3 uAudio;
uniform float uBassExpand;

varying vec2 vUv;
varying vec3 vNoisePos;
varying vec3 vColorA;
varying vec3 vColorB;
varying float vIntensity;
varying float vSeed;

void main() {
  float scale = iScale * (1.0 + uAudio.x * uBassExpand);
  vec2 q = position.xy;
  vec3 offset = (uCamRight * q.x * iStretch + uCamUp * q.y) * scale;
  vec3 local = iCenter + offset;
  vUv = q;
  vNoisePos = (iCenter + offset * 0.9) / max(iScale, 1.0) * 1.35 + vec3(iSeed);
  vColorA = iColorA;
  vColorB = iColorB;

  // Fade clouds the camera is inside of: no fullscreen smears, and less overdraw up close.
  float camDist = length(uCamPosLocal - iCenter);
  float nearFade = smoothstep(scale * 0.35, scale * 1.3, camDist);
  vIntensity = iIntensity * nearFade;
  vSeed = iSeed;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.0);
}
`;

export const NEBULA_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
uniform float uOpacity;
uniform vec3 uAudio;

varying vec2 vUv;
varying vec3 vNoisePos;
varying vec3 vColorA;
varying vec3 vColorB;
varying float vIntensity;
varying float vSeed;

void main() {
  if (vIntensity < 0.002) discard;
  float r = length(vUv) * 2.0;
  if (r > 1.0) discard;
  float t = uTime * 0.018;
  vec3 p = vNoisePos + vec3(t, -t * 0.6, t * 0.4);
  // Domain warping gives filamentary, organic structure.
  vec3 warp = vec3(fbm3(p + vec3(0.0, t, 0.0)), fbm3(p + vec3(5.2, 1.3, t)), fbm3(p + vec3(t, 7.1, 2.4)));
  float n = fbm4(p * 1.4 + warp * (1.1 + uAudio.x * 0.35));
  float falloff = pow(max(1.0 - r, 0.0), 1.4);
  float density = pow(smoothstep(0.0, 0.75, n + falloff * 0.35 - 0.1), 1.7) * falloff;
  // Thin ridges where the warped field crosses zero read as gas filaments.
  float ridge = 1.0 - abs(fbm3(p * 2.4 + warp * 1.3));
  float filaments = pow(max(ridge, 0.0), 8.0) * falloff * smoothstep(-0.3, 0.3, n);
  vec3 col = mix(vColorA, vColorB, smoothstep(-0.4, 0.5, warp.x + n * 0.6));
  col += vec3(1.0, 0.92, 0.85) * filaments * 0.25;
  float a = (density * 0.8 + filaments * 0.55) * vIntensity * uOpacity * (1.0 + uAudio.y * 0.25);
  gl_FragColor = vec4(col * a, 1.0);
}
`;

export const DUST_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
uniform float uOpacity;

varying vec2 vUv;
varying vec3 vNoisePos;
varying vec3 vColorA;
varying vec3 vColorB;
varying float vIntensity;
varying float vSeed;

void main() {
  float r = length(vUv) * 2.0;
  if (r > 1.0 || vIntensity < 0.002) discard;
  vec3 p = vNoisePos * 1.6 + vec3(uTime * 0.01);
  float n = fbm3(p);
  float falloff = pow(max(1.0 - r, 0.0), 1.3);
  float a = smoothstep(-0.2, 0.5, n + falloff * 0.4 - 0.1) * falloff * vIntensity * uOpacity;
  gl_FragColor = vec4(vColorA, a);
}
`;

/** Broad, soft glows (galactic core, faint intergalactic veils). */
export const HAZE_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
uniform float uOpacity;
uniform vec3 uAudio;

varying vec2 vUv;
varying vec3 vNoisePos;
varying vec3 vColorA;
varying vec3 vColorB;
varying float vIntensity;
varying float vSeed;

void main() {
  float r = length(vUv) * 2.0;
  if (r > 1.0 || vIntensity < 0.002) discard;
  vec3 p = vNoisePos * 0.7 + vec3(uTime * 0.006, 0.0, -uTime * 0.004);
  float n = fbm3(p);
  float core = exp(-r * r * 9.0);
  float body = pow(max(1.0 - r, 0.0), 2.4) * (0.65 + 0.35 * n);
  vec3 col = mix(vColorB, vColorA, core + 0.3 * n);
  float a = (core * 0.9 + body * 0.6) * vIntensity * uOpacity * (1.0 + uAudio.x * 0.2);
  gl_FragColor = vec4(col * a, 1.0);
}
`;
