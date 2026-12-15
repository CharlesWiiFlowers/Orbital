import { NOISE_GLSL } from './noise.glsl';

export const EVENT_VERTEX = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  vUv = position.xy * 2.0;
  gl_Position = projectionMatrix * mv;
}
`;

/** Stellar event visuals: flash with diffraction spikes, then an expanding, filamentary remnant shell. */
export const EVENT_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
uniform float uAge;
uniform float uKind;   // 1 nova, 2 supernova, 3 collapse
uniform vec3 uColor;
uniform vec3 uShellColor;
uniform float uSeed;
varying vec2 vUv;

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float age = uAge;
  vec3 col = vec3(0.0);

  float flashStrength = uKind > 1.5 && uKind < 2.5 ? 1.0 : (uKind < 1.5 ? 0.35 : 0.12);
  float flashDecay = uKind > 1.5 && uKind < 2.5 ? 0.55 : 0.9;
  float flash = flashStrength * exp(-age * flashDecay) * smoothstep(0.0, 0.25, age);
  float core = exp(-r * r * 260.0) * 3.0 + exp(-r * 22.0) * 0.6;
  float spikes = (exp(-abs(vUv.x) * 160.0) + exp(-abs(vUv.y) * 160.0)) * exp(-r * 4.0) * 0.7;
  col += uColor * flash * (core + spikes);

  if (uKind > 1.5 && uKind < 2.5) {
    float radius = 0.06 + 0.55 * (1.0 - exp(-age * 0.07));
    float ang = atan(vUv.y, vUv.x);
    float n = fbm3(vec3(cos(ang) * 2.0, sin(ang) * 2.0, uSeed + age * 0.03));
    float rr = radius * (1.0 + n * 0.22);
    float shell = exp(-pow((r - rr) / (0.018 + 0.04 * radius), 2.0));
    float fill = smoothstep(rr, rr * 0.2, r) * 0.18;
    float life = smoothstep(0.0, 1.5, age) * exp(-age * 0.045);
    col += mix(uShellColor, uColor, 0.25) * (shell + fill * (0.6 + 0.4 * n)) * life * 0.9;
  }
  if (uKind > 2.5) {
    float pulse = exp(-age * 0.25) * smoothstep(0.0, 2.0, age);
    float ring = exp(-pow((r - 0.12 - age * 0.004) / 0.02, 2.0));
    col += uShellColor * ring * pulse * 0.5;
  }
  gl_FragColor = vec4(col, 1.0);
}
`;
