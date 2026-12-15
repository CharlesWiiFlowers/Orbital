export interface Palette {
  name: string;
  /** Emission nebula colours (hex). */
  nebula: string[];
  /** Golden / warm highlight used sparingly. */
  accent: string;
  /** Galactic core tint. */
  core: string;
  /** Deep-sky backdrop: base, band, secondary. */
  sky: [string, string, string];
  dust: string;
}

export const PALETTES: Palette[] = [
  {
    name: 'VIOLET REACH',
    nebula: ['#7a4dff', '#3a2cff', '#b44dff', '#2fd2ff'],
    accent: '#ffc46b',
    core: '#ffe0b0',
    sky: ['#05030d', '#1a0c3c', '#061232'],
    dust: '#07040c',
  },
  {
    name: 'CYAN DRIFT',
    nebula: ['#1fc6ff', '#2a5cff', '#6c4dff', '#4cf0ff'],
    accent: '#ffd08a',
    core: '#fff0d2',
    sky: ['#02060d', '#071c3a', '#120a30'],
    dust: '#03060b',
  },
  {
    name: 'MAGENTA VEIL',
    nebula: ['#ff3fb0', '#8a3cff', '#3b2cff', '#ff78cf'],
    accent: '#ffbd66',
    core: '#ffd9bf',
    sky: ['#07030b', '#2a0a33', '#0b0c30'],
    dust: '#09040a',
  },
  {
    name: 'AURUM DEEP',
    nebula: ['#6a3cff', '#2440ff', '#ffb35a', '#ff4fa3'],
    accent: '#ffb85c',
    core: '#ffd79a',
    sky: ['#050409', '#1b0e2e', '#1a1206'],
    dust: '#080509',
  },
  {
    name: 'ABYSSAL BLUE',
    nebula: ['#2440ff', '#1fb8ff', '#8a3cff', '#e04dff'],
    accent: '#ffcf7a',
    core: '#e8ecff',
    sky: ['#020309', '#06103a', '#140830'],
    dust: '#030409',
  },
];
