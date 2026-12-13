import { randomSeed, sanitizeSeed } from '../core/random';

/** Seeds live in the query string (?seed=...) — no client routing, so refreshes are always safe on static hosting. */
export function readSeedFromUrl(): string {
  const raw = new URLSearchParams(window.location.search).get('seed');
  const clean = raw ? sanitizeSeed(raw) : '';
  return clean || randomSeed();
}

export function writeSeedToUrl(seed: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('seed', seed);
  window.history.replaceState(null, '', url);
}
