import { CONFIG } from '../config/config';
import { Random } from '../core/random';
import type { StarBuffers } from '../universe/types';
import type { Vec3Tuple } from '../config/config';

export type StellarEventKind = 'nova' | 'supernova' | 'collapse';

export interface StellarEvent {
  id: number;
  kind: StellarEventKind;
  starIndex: number;
  /** Galaxy-local position. */
  position: Vec3Tuple;
  /** Simulation time at which the event started. */
  time: number;
  temperature: number;
  /** Distance from galactic centre in scene units. */
  radius: number;
  catalog: string;
}

const KIND_CODE: Record<StellarEventKind, number> = { nova: 1, supernova: 2, collapse: 3 };

interface EventAttribute {
  array: ArrayLike<number> & { [index: number]: number };
  needsUpdate: boolean;
  addUpdateRange(start: number, count: number): void;
}

/**
 * Lightweight, abstract stellar evolution. Continuous luminosity, pulsation and the
 * birth/giant/death cycle run on the GPU from per-star attributes; this class owns
 * simulated time and schedules discrete dramatic events, writing them into the
 * star event attribute. Advances with delta time only — never frame count.
 */
export class StellarSimulation {
  time = 0;
  private nextEventIn: number;
  private rng: Random;
  private nextId = 1;
  private readonly hotStars: number[] = [];
  private readonly active: StellarEvent[] = [];

  constructor(
    private readonly stars: StarBuffers,
    private readonly eventAttr: EventAttribute,
    seed: string,
    private readonly onEvent: (e: StellarEvent) => void,
  ) {
    this.rng = new Random(`${seed}:events`);
    for (let i = 0; i < stars.count; i++) {
      if (stars.temperature[i] > 11000 && stars.population[i] !== 1) this.hotStars.push(i);
    }
    // The first event arrives soon so a new universe immediately feels alive.
    this.nextEventIn = this.rng.range(2.5, 5);
  }

  update(dt: number) {
    this.time += dt;
    this.nextEventIn -= dt;
    if (this.nextEventIn <= 0) {
      const [a, b] = CONFIG.simulation.eventInterval;
      this.nextEventIn = this.rng.range(a, b);
      this.trigger();
    }
    // Retire events whose visuals have fully played out.
    for (let i = this.active.length - 1; i >= 0; i--) {
      if (this.time - this.active[i].time > 200) {
        this.clearStar(this.active[i].starIndex);
        this.active.splice(i, 1);
      }
    }
  }

  /** Force an event now (used by the UI and tests). */
  trigger(kind?: StellarEventKind): StellarEvent | null {
    if (this.active.length >= CONFIG.simulation.maxActiveEvents * 4) return null;
    const roll = this.rng.next();
    const k: StellarEventKind = kind ?? (roll < 0.42 ? 'supernova' : roll < 0.78 ? 'nova' : 'collapse');
    const index = this.pickStar(k);
    if (index < 0) return null;
    const p = this.stars.positions;
    const position: Vec3Tuple = [p[index * 3], p[index * 3 + 1], p[index * 3 + 2]];
    const event: StellarEvent = {
      id: this.nextId++,
      kind: k,
      starIndex: index,
      position,
      time: this.time,
      temperature: this.stars.temperature[index],
      radius: Math.hypot(position[0], position[2]),
      catalog: `${k === 'supernova' ? 'SN' : k === 'nova' ? 'N' : 'WD'}-${String(index).padStart(6, '0')}`,
    };
    this.eventAttr.array[index * 2] = this.time;
    this.eventAttr.array[index * 2 + 1] = KIND_CODE[k];
    this.eventAttr.addUpdateRange(index * 2, 2);
    this.eventAttr.needsUpdate = true;
    this.active.push(event);
    this.onEvent(event);
    return event;
  }

  private pickStar(kind: StellarEventKind): number {
    const busy = new Set(this.active.map((e) => e.starIndex));
    for (let attempt = 0; attempt < 24; attempt++) {
      const index =
        kind === 'supernova' && this.hotStars.length > 0
          ? this.hotStars[Math.floor(this.rng.next() * this.hotStars.length)]
          : Math.floor(this.rng.next() * this.stars.count);
      if (!busy.has(index) && this.stars.population[index] !== 3) return index;
    }
    return -1;
  }

  private clearStar(index: number) {
    this.eventAttr.array[index * 2 + 1] = 0;
    this.eventAttr.addUpdateRange(index * 2, 2);
    this.eventAttr.needsUpdate = true;
  }
}
