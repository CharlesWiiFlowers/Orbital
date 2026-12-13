import { CONFIG, type Vec3Tuple } from '../config/config';
import { Random, hashSeed } from '../core/random';
import { hexToRGB, mixRGB, temperatureToRGB } from '../core/color';
import { PALETTES } from './palettes';
import type { Cloud, DistantGalaxy, FieldStars, GalaxySpec, StarBuffers, UniverseSpec } from './types';

export interface GenerateOptions {
  /** 0.4 .. 1 — scales particle counts on weaker devices. */
  quality?: number;
}

const TAU = Math.PI * 2;

/** Build a complete, deterministic universe description from a seed. */
export function generateUniverse(seed: string, options: GenerateOptions = {}): UniverseSpec {
  const quality = options.quality ?? 1;
  const root = new Random(seed);
  const palette = root.fork('palette').pick(PALETTES);
  const galaxy = generateGalaxySpec(root.fork('galaxy'));
  const stars = generateStars(root.fork('stars'), galaxy, palette.core, quality);
  const { nebulae, dust, haze, veils } = generateClouds(root.fork('clouds'), galaxy, palette);
  const field = generateField(root.fork('field'), quality);
  const distantGalaxies = generateDistantGalaxies(root.fork('distant'), palette);
  const sky = root.fork('sky');
  const bandNormal = normalize([sky.gaussian(), sky.gaussian() * 0.6 + 1.2, sky.gaussian()]);

  return {
    seed,
    designation: `ORB-${(hashSeed(seed) & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`,
    palette,
    galaxy,
    stars,
    field,
    nebulae,
    dust,
    haze,
    veils,
    distantGalaxies,
    skyOffset: [sky.range(-500, 500), sky.range(-500, 500), sky.range(-500, 500)],
    skyBandNormal: bandNormal,
  };
}

function generateGalaxySpec(rng: Random): GalaxySpec {
  const arms = rng.pick([2, 2, 3, 3, 4, 4, 5]);
  const pitchDeg = rng.range(11, 24);
  const barred = rng.chance(0.45);
  const radius = rng.range(...CONFIG.galaxy.radius);
  const morph = pitchDeg < 15 ? 'a' : pitchDeg < 19 ? 'b' : 'c';
  return {
    arms,
    pitchDeg,
    radius,
    bulgeRadius: radius * rng.range(0.1, 0.17),
    barLength: barred ? radius * rng.range(0.16, 0.26) : 0,
    thickness: rng.range(1.6, 3.2),
    tilt: [rng.range(-0.22, 0.22), 0, rng.range(-0.18, 0.18)],
    spin: rng.chance(0.5) ? 1 : -1,
    morphology: `${barred ? 'SB' : 'S'}${morph}`,
  };
}

/** Angle of a logarithmic spiral arm at radius r. */
function spiralAngle(g: GalaxySpec, arm: number, r: number): number {
  const r0 = Math.max(g.barLength, g.bulgeRadius * 0.6, 2);
  const k = 1 / Math.tan((g.pitchDeg * Math.PI) / 180);
  return (arm / g.arms) * TAU + k * Math.log(Math.max(r, r0) / r0) * g.spin;
}

function sampleTemperature(rng: Random, population: 'young' | 'disk' | 'old'): number {
  const u = rng.next();
  if (population === 'young') return u < 0.35 ? rng.range(9000, 28000) : u < 0.75 ? rng.range(6000, 9500) : rng.range(4200, 6200);
  if (population === 'disk') return u < 0.08 ? rng.range(8000, 14000) : u < 0.55 ? rng.range(5200, 7500) : rng.range(3300, 5300);
  return u < 0.15 ? rng.range(5500, 6500) : rng.range(2900, 5200);
}

function generateStars(rng: Random, g: GalaxySpec, coreHex: string, quality: number): StarBuffers {
  const [minCount, maxCount] = CONFIG.galaxy.starCount;
  const total = Math.floor(rng.range(minCount, maxCount) * quality);
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const life = new Float32Array(total * 4);
  const seeds = new Float32Array(total);
  const population = new Uint8Array(total);
  const temperature = new Float32Array(total);
  const coreTint = hexToRGB(coreHex);

  const fractions = { arm: rng.range(0.5, 0.62), bulge: rng.range(0.12, 0.18), cluster: 0.05, halo: 0.025 };
  const armSpread = rng.range(0.18, 0.32);
  const scaleLength = g.radius * rng.range(0.3, 0.42);

  // Bright star-forming knots strung along the arms.
  const clusterCenters: Vec3Tuple[] = [];
  const clusterCount = rng.int(26, 48);
  for (let i = 0; i < clusterCount; i++) {
    const r = rng.range(g.bulgeRadius * 1.5, g.radius * 0.92);
    const a = spiralAngle(g, rng.int(0, g.arms - 1), r) + rng.gaussian(0, 0.08);
    clusterCenters.push([Math.cos(a) * r, rng.gaussian(0, g.thickness * 0.4), Math.sin(a) * r]);
  }
  // A few globular clusters orbiting in the halo.
  const globulars: Vec3Tuple[] = [];
  for (let i = 0, n = rng.int(5, 10); i < n; i++) {
    const r = rng.range(g.radius * 0.35, g.radius * 1.1);
    const a = rng.range(0, TAU);
    const e = rng.range(-0.6, 0.6);
    globulars.push([Math.cos(a) * r, e * r * 0.5, Math.sin(a) * r]);
  }

  let i = 0;
  const write = (x: number, y: number, z: number, temp: number, size: number, lifespan: number, pop: number, tint = 0) => {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    let c = temperatureToRGB(temp);
    if (tint > 0) c = mixRGB(c, coreTint, tint);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
    sizes[i] = size;
    const variable = rng.chance(0.035);
    life[i * 4] = -rng.range(0, lifespan);
    life[i * 4 + 1] = lifespan;
    life[i * 4 + 2] = variable ? rng.range(0.6, 2.6) : rng.range(0.15, 0.9);
    life[i * 4 + 3] = variable ? rng.range(0.25, 0.55) : rng.range(0.0, 0.07);
    seeds[i] = rng.next();
    population[i] = pop;
    temperature[i] = temp;
    i++;
  };

  // Hotter (more massive) stars burn out sooner and are slightly larger.
  const lifespanFor = (temp: number) => (temp > 12000 ? rng.range(70, 220) : temp > 7000 ? rng.range(220, 700) : rng.range(700, 2600));
  const sizeFor = (temp: number) => {
    const base = 0.32 + Math.pow(rng.next(), 6) * 1.8;
    return base * (temp > 10000 ? 1.35 : temp < 4000 ? 0.85 : 1);
  };

  const armCount = Math.floor(total * fractions.arm);
  const bulgeCount = Math.floor(total * fractions.bulge);
  const clusterStarCount = Math.floor(total * fractions.cluster);
  const haloCount = Math.floor(total * fractions.halo);

  // Spiral arms.
  for (let n = 0; n < armCount; n++) {
    const r = Math.min(g.radius * 1.08, g.bulgeRadius * 0.5 + -Math.log(1 - rng.next() * 0.985) * scaleLength);
    const arm = rng.int(0, g.arms - 1);
    const young = rng.chance(0.42);
    const spread = (young ? armSpread * 0.45 : armSpread) * (0.6 + 0.8 * (1 - r / g.radius));
    const a = spiralAngle(g, arm, r) + rng.gaussian(0, spread) + (young ? 0.04 * g.spin : 0);
    const rr = r + rng.gaussian(0, 1.4);
    const h = g.thickness * (young ? 0.35 : 0.8) * (1 + 1.5 * Math.exp(-r / (g.bulgeRadius * 2)));
    const temp = sampleTemperature(rng, young ? 'young' : 'disk');
    write(Math.cos(a) * rr, rng.gaussian(0, h), Math.sin(a) * rr, temp, sizeFor(temp), lifespanFor(temp), 0);
  }

  // Inter-arm disk (fills the rest of the budget left after other populations).
  const diskCount = total - armCount - bulgeCount - clusterStarCount - haloCount;
  for (let n = 0; n < diskCount; n++) {
    const r = Math.min(g.radius * 1.15, g.bulgeRadius * 0.7 + -Math.log(1 - rng.next() * 0.99) * scaleLength * 1.1);
    const a = rng.range(0, TAU);
    const temp = sampleTemperature(rng, 'disk');
    const h = g.thickness * (1 + 2 * Math.exp(-r / (g.bulgeRadius * 2)));
    write(Math.cos(a) * r, rng.gaussian(0, h), Math.sin(a) * r, temp, sizeFor(temp) * 0.85, lifespanFor(temp), 0);
  }

  // Bulge (+ optional bar): old, golden, dense.
  for (let n = 0; n < bulgeCount; n++) {
    const onBar = g.barLength > 0 && rng.chance(0.45);
    let x: number;
    let y: number;
    let z: number;
    if (onBar) {
      x = rng.gaussian(0, g.barLength * 0.55);
      z = rng.gaussian(0, g.bulgeRadius * 0.28);
      y = rng.gaussian(0, g.bulgeRadius * 0.22);
    } else {
      const r = Math.abs(rng.gaussian(0, g.bulgeRadius * 0.75));
      const th = rng.range(0, TAU);
      const ph = Math.acos(rng.range(-1, 1));
      x = r * Math.sin(ph) * Math.cos(th);
      y = r * Math.cos(ph) * 0.62;
      z = r * Math.sin(ph) * Math.sin(th);
    }
    const temp = sampleTemperature(rng, 'old');
    write(x, y, z, temp, sizeFor(temp) * 0.6, lifespanFor(temp) * 1.5, 1, 0.45);
  }

  // Star-forming knots and globular clusters.
  for (let n = 0; n < clusterStarCount; n++) {
    const globular = rng.chance(0.3);
    if (globular) {
      const c = rng.pick(globulars);
      const s = rng.range(0.6, 1.8);
      const temp = sampleTemperature(rng, 'old');
      write(c[0] + rng.gaussian(0, s), c[1] + rng.gaussian(0, s), c[2] + rng.gaussian(0, s), temp, sizeFor(temp) * 0.8, lifespanFor(temp) * 2, 2, 0.3);
    } else {
      const c = rng.pick(clusterCenters);
      const s = rng.range(0.4, 2.2);
      const temp = sampleTemperature(rng, 'young');
      write(c[0] + rng.gaussian(0, s), c[1] + rng.gaussian(0, s * 0.4), c[2] + rng.gaussian(0, s), temp, sizeFor(temp) * 1.15, lifespanFor(temp), 2);
    }
  }

  // Sparse stellar halo.
  for (let n = 0; n < haloCount; n++) {
    const r = g.radius * (0.2 + Math.pow(rng.next(), 0.7) * 1.3);
    const th = rng.range(0, TAU);
    const ph = Math.acos(rng.range(-1, 1));
    const temp = sampleTemperature(rng, 'old');
    write(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.55, r * Math.sin(ph) * Math.sin(th), temp, sizeFor(temp) * 0.7, lifespanFor(temp) * 2, 3);
  }

  return { count: i, positions, colors, sizes, life, seeds, population, temperature };
}

function generateClouds(rng: Random, g: GalaxySpec, palette: (typeof PALETTES)[number]) {
  const neb = palette.nebula.map(hexToRGB);
  const accent = hexToRGB(palette.accent);
  const nebulae: Cloud[] = [];
  const dust: Cloud[] = [];
  const haze: Cloud[] = [];
  const veils: Cloud[] = [];

  const [nMin, nMax] = CONFIG.nebula.clouds;
  for (let n = 0, count = rng.int(nMin, nMax); n < count; n++) {
    const r = rng.range(g.bulgeRadius * 1.6, g.radius * 0.95);
    const a = spiralAngle(g, rng.int(0, g.arms - 1), r) + rng.gaussian(0, 0.12) + 0.05 * g.spin;
    const golden = rng.chance(0.08);
    const ca = golden ? accent : rng.pick(neb);
    const cb = rng.pick(neb);
    nebulae.push({
      position: [Math.cos(a) * r, rng.gaussian(0, g.thickness * 0.6), Math.sin(a) * r],
      scale: rng.range(7, 24) * (0.7 + 0.6 * (r / g.radius)),
      colorA: ca,
      colorB: cb,
      intensity: rng.range(0.45, 1),
      seed: rng.range(0, 100),
      stretch: rng.range(1, 1.9),
    });
  }

  const [dMin, dMax] = CONFIG.nebula.dustLanes;
  const dustColor = hexToRGB(palette.dust);
  for (let n = 0, count = rng.int(dMin, dMax); n < count; n++) {
    const r = rng.range(g.bulgeRadius * 1.1, g.radius * 0.85);
    // Dust sits on the inner (trailing) edge of each arm.
    const a = spiralAngle(g, rng.int(0, g.arms - 1), r) - 0.11 * g.spin + rng.gaussian(0, 0.05);
    dust.push({
      position: [Math.cos(a) * r, rng.gaussian(0, g.thickness * 0.25), Math.sin(a) * r],
      scale: rng.range(5, 14),
      colorA: dustColor,
      colorB: dustColor,
      intensity: rng.range(0.35, 0.7),
      seed: rng.range(0, 100),
      stretch: rng.range(1.2, 2.4),
    });
  }

  // Core glow and wide, faint haze for atmospheric depth.
  const core = hexToRGB(palette.core);
  haze.push({ position: [0, 0, 0], scale: g.bulgeRadius * 4.2, colorA: core, colorB: accent, intensity: 0.35, seed: rng.range(0, 100), stretch: g.barLength > 0 ? 1.5 : 1 });
  haze.push({ position: [0, 0, 0], scale: g.radius * 1.5, colorA: neb[0], colorB: neb[1], intensity: 0.035, seed: rng.range(0, 100), stretch: 1 });
  for (let n = 0, count = rng.int(5, 9); n < count; n++) {
    const d = rng.range(320, 900);
    const dir = normalize([rng.gaussian(), rng.gaussian() * 0.5, rng.gaussian()]);
    veils.push({
      position: [dir[0] * d, dir[1] * d, dir[2] * d],
      scale: rng.range(260, 520),
      colorA: rng.pick(neb),
      colorB: rng.pick(neb),
      intensity: rng.range(0.035, 0.085),
      seed: rng.range(0, 100),
      stretch: rng.range(1, 2),
    });
  }

  return { nebulae, dust, haze, veils };
}

function generateField(rng: Random, quality: number): FieldStars {
  const count = Math.floor(CONFIG.starfield.count * (0.6 + 0.4 * quality));
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const { innerRadius, outerRadius } = CONFIG.starfield;
  for (let i = 0; i < count; i++) {
    const dir = normalize([rng.gaussian(), rng.gaussian(), rng.gaussian()]);
    const d = rng.range(innerRadius, outerRadius);
    positions.set([dir[0] * d, dir[1] * d, dir[2] * d], i * 3);
    const t = rng.chance(0.25) ? rng.range(7000, 20000) : rng.range(3200, 7000);
    colors.set(temperatureToRGB(t), i * 3);
    sizes[i] = 0.7 + Math.pow(rng.next(), 12) * 4.2;
    seeds[i] = rng.next();
  }
  return { count, positions, colors, sizes, seeds };
}

function generateDistantGalaxies(rng: Random, palette: (typeof PALETTES)[number]): DistantGalaxy[] {
  const out: DistantGalaxy[] = [];
  const tints = [hexToRGB(palette.core), hexToRGB(palette.accent), ...palette.nebula.map(hexToRGB)];
  const [min, max] = CONFIG.backgroundGalaxies;
  for (let n = 0, count = rng.int(min, max); n < count; n++) {
    const dir = normalize([rng.gaussian(), rng.gaussian() * 0.8, rng.gaussian()]);
    const d = rng.range(2200, 3800);
    out.push({
      position: [dir[0] * d, dir[1] * d, dir[2] * d],
      size: rng.range(28, 120) * (rng.chance(0.15) ? 1.8 : 1),
      color: mixRGB(rng.pick(tints), [1, 0.95, 0.88], rng.range(0.3, 0.7)),
      kind: rng.chance(0.6) ? 1 : 0,
      inclination: rng.range(0.15, 1),
      rotation: rng.range(0, Math.PI),
      arms: rng.int(2, 4),
      seed: rng.range(0, 100),
    });
  }
  return out;
}

function normalize(v: Vec3Tuple): Vec3Tuple {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
