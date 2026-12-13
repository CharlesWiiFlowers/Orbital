import { describe, expect, it } from 'vitest';
import { generateUniverse } from './generate';
import { Random, hashSeed, sanitizeSeed } from '../core/random';

const opts = { quality: 0.4 };

describe('seeded randomness', () => {
  it('is deterministic per seed', () => {
    const a = new Random(hashSeed('ORBITAL'));
    const b = new Random(hashSeed('ORBITAL'));
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it('sanitizes user input', () => {
    expect(sanitizeSeed('  kx7p 2m4q!! ')).toMatch(/^[A-Z0-9-]+$/);
  });
});

describe('generateUniverse', () => {
  it('reproduces the same universe for the same seed', () => {
    const a = generateUniverse('KX7P-2M4Q', opts);
    const b = generateUniverse('KX7P-2M4Q', opts);
    expect(a.galaxy).toEqual(b.galaxy);
    expect(Array.from(a.stars.positions.slice(0, 300))).toEqual(Array.from(b.stars.positions.slice(0, 300)));
  });

  it('produces different universes for different seeds', () => {
    const a = generateUniverse('KX7P-2M4Q', opts);
    const b = generateUniverse('ZEN-7', opts);
    expect(a.galaxy).not.toEqual(b.galaxy);
    expect(Array.from(a.stars.positions.slice(0, 30))).not.toEqual(Array.from(b.stars.positions.slice(0, 30)));
  });

  it('fills star buffers with finite values', () => {
    const u = generateUniverse('AB12-CD34', opts);
    expect(u.stars.positions.every(Number.isFinite)).toBe(true);
    expect(u.nebulae.length).toBeGreaterThan(0);
  });
});
