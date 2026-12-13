import { NOISE_GLSL } from './noise.glsl';

export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Deep-space backdrop: a faint galactic band plus cold and warm interstellar haze. */
export const SKY_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
uniform vec3 uOffset;
uniform vec3 uBandNormal;
uniform vec3 uBase;
uniform vec3 uBand;
uniform vec3 uSecondary;
uniform vec3 uAudio;
varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  vec3 p = d * 2.2 + uOffset * 0.01 + vec3(uTime * 0.0015);
  float n = fbm4(p);
  float n2 = fbm3(p * 2.6 + vec3(3.0));
  float band = exp(-pow(dot(d, uBandNormal) * 3.2, 2.0));
  float clouds = smoothstep(-0.1, 0.8, n + band * 0.5);
  vec3 col = uBase;
  col += uBand * clouds * (0.35 + 0.65 * band) * 0.9;
  col += uSecondary * smoothstep(0.1, 0.7, n2) * 0.5;
  // Dark lanes in the band.
  col *= 1.0 - band * smoothstep(0.2, 0.6, n2) * 0.45;
  col *= 1.0 + uAudio.x * 0.15;
  gl_FragColor = vec4(col, 1.0);
}
`;
