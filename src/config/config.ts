/** Central tuning knobs for ORBITAL. Values are in scene units / seconds. */
export const CONFIG = {
  render: {
    maxPixelRatio: 1.75,
    fov: 55,
    near: 0.1,
    far: 20000,
    bloom: { strength: 0.85, radius: 0.6, threshold: 0.32 },
  },
  galaxy: {
    /** Star count range for the galactic disk (scaled by the quality factor). */
    starCount: [90000, 140000] as [number, number],
    radius: [90, 135] as [number, number],
    /** Rigid rotation of the whole galaxy, radians per simulated second. */
    rotationSpeed: 0.012,
  },
  starfield: { count: 14000, innerRadius: 1400, outerRadius: 4200 },
  nebula: { clouds: [55, 95] as [number, number], dustLanes: [70, 120] as [number, number] },
  backgroundGalaxies: [9, 18] as [number, number],
  simulation: {
    /** Simulated seconds per real second at 1x. */
    timeScale: 1,
    /** Mean real-time seconds between dramatic stellar events. */
    eventInterval: [7, 16] as [number, number],
    maxActiveEvents: 6,
    /** Simulated "million years" per simulated second shown in the HUD. */
    myrPerSecond: 0.85,
  },
  camera: {
    home: { position: [0, 105, 235] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
    minDistance: 6,
    maxDistance: 900,
    observeAutoRotate: 0.18,
  },
  audio: {
    fftSize: 2048,
    /** Hz ranges used for the three bands. */
    bands: { bass: [20, 180], mid: [180, 2200], treble: [2200, 12000] } as Record<string, [number, number]>,
    /** Exponential smoothing rates (1/s) when levels rise / fall. */
    attackRate: 11,
    releaseRate: 3,
    defaultSensitivity: 1,
  },
} as const;

export type Vec3Tuple = [number, number, number];
