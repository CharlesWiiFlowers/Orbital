/** Galaxy stars: lifecycle, pulsation, events and audio response are evaluated on the GPU. */
export const STAR_VERTEX = /* glsl */ `
attribute vec3 color;
attribute float aSize;
attribute vec4 aLife;   // birth, lifespan, pulse freq, pulse amp
attribute vec2 aEvent;  // event start time, event type (0 none, 1 nova, 2 supernova, 3 collapse)
attribute float aSeed;

uniform float uTime;
uniform float uScale;
uniform float uBrightness;
uniform float uTwinkle;
uniform vec3 uAudio;    // bass, mid, treble (smoothed, 0..~1.5)

varying vec3 vColor;
varying float vAlpha;

void main() {
  float age = mod(uTime - aLife.x, aLife.y);
  float p = age / aLife.y;

  // Birth -> main sequence -> giant -> fade.
  float lum = smoothstep(0.0, 0.04, p) * (1.0 - smoothstep(0.972, 1.0, p));
  float giant = smoothstep(0.84, 0.95, p);
  lum *= 0.85 + 0.25 * p + giant * 1.4;
  vec3 col = mix(color, color * vec3(1.3, 0.7, 0.42), giant * 0.8);
  float size = aSize * (1.0 + giant * 0.9);

  // Intrinsic variability: most stars barely breathe, a few are strong variables.
  lum *= 1.0 + aLife.w * sin(uTime * aLife.z + aSeed * 6.2831);

  // Scheduled events driven by the CPU simulation.
  if (aEvent.y > 0.5) {
    float te = uTime - aEvent.x;
    if (te >= 0.0) {
      if (aEvent.y < 1.5) {
        float k = exp(-te * 0.32);
        lum *= 1.0 + 9.0 * k;
        size *= 1.0 + 1.8 * k;
        col = mix(col, vec3(0.85, 0.92, 1.0), k * 0.6);
      } else if (aEvent.y < 2.5) {
        float flash = exp(-te * 0.45);
        float alive = (1.0 - smoothstep(1.0, 9.0, te)) + smoothstep(140.0, 170.0, te);
        lum *= (1.0 + 26.0 * flash) * min(alive, 1.0);
        size *= 1.0 + 3.0 * flash;
        col = mix(col, vec3(1.0, 0.95, 0.9), flash);
      } else {
        float alive = (1.0 - smoothstep(0.0, 24.0, te)) + smoothstep(150.0, 180.0, te);
        col = mix(col, col * vec3(1.4, 0.55, 0.3), smoothstep(0.0, 12.0, te) * (1.0 - smoothstep(24.0, 30.0, te)));
        lum *= min(alive, 1.0) * (1.0 + 1.2 * smoothstep(0.0, 8.0, te) * (1.0 - smoothstep(8.0, 24.0, te)));
      }
    }
  }

  // Audio: mids lift stellar luminosity, treble adds fine shimmer.
  lum *= 1.0 + uAudio.y * 0.55;
  float shimmer = sin(uTime * (2.5 + aSeed * 11.0) + aSeed * 91.0);
  lum *= 1.0 + shimmer * (0.06 * uTwinkle + uAudio.z * 0.5 * step(0.55, aSeed));

  vec3 pos = position;
  // Gentle epicyclic drift so the disk never looks frozen.
  float r = length(pos.xz);
  pos.y += sin(uTime * 0.21 + aSeed * 37.0) * 0.12;
  // Bass sends a slow density ripple outward through the disk.
  float ripple = sin(r * 0.075 - uTime * 1.3) * uAudio.x;
  pos.xz *= 1.0 + ripple * 0.018;
  pos.y += ripple * 0.35 * exp(-r * 0.01);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float px = size * uScale / max(-mv.z, 0.001);
  float alpha = lum * uBrightness;
  // Sub-pixel stars keep a 1px footprint but lose energy, avoiding aliasing shimmer.
  if (px < 1.5) {
    alpha *= (px * px) / 2.25;
    px = 1.5;
  }
  // Stars stay point-like up close: past a soft cap, size grows slowly and
  // brightness falls so additive pile-up cannot blow out the frame.
  float cap = 6.0 + size * 2.0;
  if (px > cap) {
    float grown = cap + sqrt(px - cap) * 1.5;
    alpha *= (cap * cap) / (grown * grown) * 0.6 + 0.4 * cap / px;
    px = grown;
  }
  gl_PointSize = min(px, 48.0);
  vColor = col;
  vAlpha = alpha;
  gl_Position = projectionMatrix * mv;
}
`;

export const STAR_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * 12.0);
  float halo = exp(-d * 5.0) * 0.18;
  float a = (core + halo) * (1.0 - smoothstep(0.75, 1.0, d));
  gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
}
`;

/** Distant field stars: fixed pixel size, twinkle, diffraction spikes for the brightest. */
export const FIELD_VERTEX = /* glsl */ `
attribute vec3 color;
attribute float aSize;
attribute float aSeed;
uniform float uTime;
uniform float uPixelRatio;
uniform float uTwinkle;
uniform vec3 uAudio;
varying vec3 vColor;
varying float vAlpha;
varying float vSpike;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 1.0 + (0.18 * uTwinkle + uAudio.z * 0.45) * sin(uTime * (1.3 + aSeed * 5.0) + aSeed * 50.0);
  float bright = smoothstep(3.9, 4.8, aSize);
  vSpike = bright;
  gl_PointSize = (aSize * (1.0 + bright * 3.0)) * uPixelRatio;
  vColor = color;
  vAlpha = (0.35 + 0.65 * smoothstep(0.7, 2.5, aSize)) * tw;
  gl_Position = projectionMatrix * mv;
}
`;

export const FIELD_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vSpike;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float core = exp(-d * d * mix(9.0, 60.0, vSpike));
  float spikes = vSpike * (exp(-abs(c.x) * 90.0) + exp(-abs(c.y) * 90.0)) * (1.0 - d) * 0.6;
  float a = (core + max(spikes, 0.0)) * (1.0 - smoothstep(0.8, 1.0, d));
  gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
}
`;
