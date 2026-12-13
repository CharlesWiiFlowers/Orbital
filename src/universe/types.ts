import type { Palette } from './palettes';
import type { Vec3Tuple } from '../config/config';

/** Packed per-star data for the galaxy point cloud (all galaxy-local coordinates). */
export interface StarBuffers {
  count: number;
  positions: Float32Array; // xyz
  colors: Float32Array; // rgb, linear
  sizes: Float32Array; // world units
  /** birth (sim s), lifespan (sim s), pulsation frequency (rad/s), pulsation amplitude */
  life: Float32Array;
  /** Per-star random in [0,1). */
  seeds: Float32Array;
  /** 0 = disk / arm, 1 = bulge, 2 = cluster, 3 = halo */
  population: Uint8Array;
  /** Approximate surface temperature (K); drives which stars can go supernova. */
  temperature: Float32Array;
}

export interface FieldStars {
  count: number;
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array; // pixels
  seeds: Float32Array;
}

export interface Cloud {
  position: Vec3Tuple;
  scale: number;
  colorA: Vec3Tuple;
  colorB: Vec3Tuple;
  intensity: number;
  seed: number;
  /** Horizontal stretch so clouds follow the arms a bit. */
  stretch: number;
}

export interface DistantGalaxy {
  position: Vec3Tuple;
  size: number;
  color: Vec3Tuple;
  /** 0 = elliptical, 1 = spiral */
  kind: number;
  inclination: number;
  rotation: number;
  arms: number;
  seed: number;
}

export interface GalaxySpec {
  arms: number;
  pitchDeg: number;
  radius: number;
  bulgeRadius: number;
  barLength: number;
  thickness: number;
  tilt: Vec3Tuple;
  spin: 1 | -1;
  morphology: string;
}

export interface UniverseSpec {
  seed: string;
  designation: string;
  palette: Palette;
  galaxy: GalaxySpec;
  stars: StarBuffers;
  field: FieldStars;
  nebulae: Cloud[];
  dust: Cloud[];
  haze: Cloud[];
  /** Large faint nebular veils between the galaxy and the deep field. */
  veils: Cloud[];
  distantGalaxies: DistantGalaxy[];
  /** Random offset for the procedural sky so every seed has a different backdrop. */
  skyOffset: Vec3Tuple;
  skyBandNormal: Vec3Tuple;
}
