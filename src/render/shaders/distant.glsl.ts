import { NOISE_GLSL } from './noise.glsl';

export const DISTANT_VERTEX = /* glsl */ `
attribute vec3 iCenter;
attribute float iSize;
attribute vec3 iColor;
attribute vec4 iShape; // kind, inclination, rotation, arms
attribute float iSeed;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vShape;
varying float vSeed;

void main() {
  vec4 mv = modelViewMatrix * vec4(iCenter, 1.0);
  mv.xy += position.xy * iSize;
  vUv = position.xy * 2.0;
  vColor = iColor;
  vShape = iShape;
  vSeed = iSeed;
  gl_Position = projectionMatrix * mv;
}
`;

export const DISTANT_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vShape;
varying float vSeed;

void main() {
  float c = cos(vShape.z), s = sin(vShape.z);
  vec2 q = mat2(c, -s, s, c) * vUv;
  q.y /= max(vShape.y, 0.08);
  float r = length(q);
  if (r > 1.0) discard;
  float a;
  if (vShape.x < 0.5) {
    a = exp(-r * 5.5) * 1.3;
  } else {
    float ang = atan(q.y, q.x);
    float arms = vShape.w;
    float spiral = 0.5 + 0.5 * cos(arms * (ang - log(r + 0.02) * 2.6) + uTime * 0.002);
    float n = snoise(vec3(q * 4.0, vSeed));
    a = exp(-r * 7.0) * 1.5 + pow(spiral, 2.0) * exp(-r * 3.2) * (0.55 + 0.25 * n);
  }
  a *= 1.0 - smoothstep(0.7, 1.0, r);
  gl_FragColor = vec4(vColor * a * 0.55, 1.0);
}
`;
