# AGENTS.md

Client-only procedural universe built with React 19, TypeScript 5.9, Vite 7, Three.js (WebGL 2 + custom GLSL), and Web Audio API. No backend, no router, no database.

## Token-Saving Rules

- **Skip large/generated files**: Never read `package-lock.json`, `dist/`, or `node_modules/`.
- **Avoid broad scans**: Use the file map below to open only the 1–2 files relevant to the task.
- **Skip CSS & shaders unless editing them**: `src/ui/styles.css` (~500 lines) and `src/render/shaders/*.glsl.ts` (~535 lines total) are only needed for styling or GPU visual work.
- **Use targeted search**: Prefer `rg` for symbols/usages instead of reading whole directories.

## Commands

- `npm run typecheck` — `tsc -b` (fast; run after TS edits)
- `npm test` — `vitest run` (`node` environment; deterministic generation tests)
- `npm run build` — `tsc -b && vite build` (full verification before PR)
- `npm run dev` — Vite dev server on `http://localhost:5173` (exposes `window.__orbital = { engine, camera, controls }`)

No linter or formatter is configured; match existing style (2-space indent, single quotes, semicolons, concise comments).

## File Map

| Area | File(s) | Owns |
| --- | --- | --- |
| Tuning constants | `src/config/config.ts` | Star/cloud counts, camera limits, bloom, sim speed, audio FFT/bands |
| RNG & color | `src/core/random.ts`, `src/core/color.ts` | `Random` (mulberry32 + `fork()`), `hashSeed`, `randomSeed`, `sanitizeSeed`, blackbody/hex RGB |
| Procedural spec | `src/universe/types.ts`, `generate.ts`, `palettes.ts` | Pure deterministic `UniverseSpec` & typed arrays from seed (no Three.js/DOM) |
| Unit tests | `src/universe/generate.test.ts` | Seed determinism, sanitization, finite buffer assertions |
| Render loop & lifecycle | `src/render/Engine.ts` | `WebGLRenderer`, `EffectComposer` (`Render`→`UnrealBloom`→`Output`→`Grade`), adaptive DPR, cross-fade, disposal |
| Scene graph | `src/render/UniverseView.ts` | Builds sky, field stars, distant galaxies, galaxy stars, dust/haze/nebula/veil instanced clouds |
| Shared uniforms | `src/render/uniforms.ts` | `uTime`, `uAudio`, `uScale`, `uPixelRatio`, `uTwinkle`, `uCamRight`, `uCamUp`, `uCamPosLocal` |
| Transient visuals | `src/render/EventEffects.ts` | Expanding billboard shaders for discrete stellar events in the rotating galaxy frame |
| Shaders | `src/render/shaders/*.glsl.ts` | `stars` (GPU lifecycle/events/audio), `clouds`, `events`, `sky`, `distant`, `grade`, `noise` |
| Simulation | `src/simulation/StellarSimulation.ts` | Sim clock & discrete `nova`/`supernova`/`collapse` scheduling; updates `eventAttribute` |
| Camera | `src/camera/CameraController.ts` | `OrbitControls` wrapper, eased home/event flights, moving-target tracking, `OBSERVE` auto-rotate |
| Audio | `src/audio/AudioEngine.ts` | Opt-in mic/file Web Audio analyser → smoothed auto-gained `{ bass, mid, treble }` |
| UI root & helpers | `src/main.tsx`, `src/ui/App.tsx`, `seedUrl.ts`, `useReducedMotion.ts` | WebGL 2 guard, `Engine` mount, keyboard shortcuts (`N`/`H`/`O`/`Esc`/`A`/`F`), `?seed=` sync |
| UI components | `src/ui/Hud.tsx`, `ControlBar.tsx`, `EventLog.tsx`, `AudioPanel.tsx`, `Intro.tsx` | Overlay readouts, seed form, transient list, audio controls, intro overlay |
| Styles & deploy | `src/ui/styles.css`, `vite.config.ts`, `.github/workflows/deploy.yml` | Theme/responsive CSS, `BASE_PATH` Vite config, GitHub Pages CI/CD |

## Architecture & Data Flow

`App.tsx` mounts `Engine` → `setUniverse(seed)` calls `generateUniverse(seed)` → `UniverseView` uploads typed buffers to GPU, `StellarSimulation` writes discrete transients to `view.eventAttribute` and notifies `EventEffects` + `App` (`EventLog`). Every frame in `Engine.tick()`: clamp `dt <= 0.1` → update fade/audio/sim/galaxy rotation/event effects/camera/shared uniforms → `composer.render(dt)` → throttle HUD `onStatus` (~4 Hz).

## Invariants & Gotchas

- **Strict TypeScript**: `tsconfig.json` enforces `strict`, `verbatimModuleSyntax` (always use `import type` for types), `noUnusedLocals`, and `noUnusedParameters`.
- **Keep `src/universe/` and `src/core/` pure**: No Three.js or browser DOM imports so Vitest (`environment: 'node'`) runs them directly.
- **Preserve RNG stream isolation**: `generateUniverse()` forks per subsystem (`root.fork('palette'|'galaxy'|'stars'|'clouds'|'field'|'distant'|'sky')`). Add new generators via a new `fork(...)` instead of drawing from an existing stream, so existing seeds stay reproducible.
- **GPU vs CPU evolution**: Continuous star lifecycles (birth, main sequence, giant, pulsation, fade) run in `src/render/shaders/stars.glsl.ts` via `aLife`. `StellarSimulation` only triggers discrete events.
- **Event kind codes must match across 4 files**: `0 = none`, `1 = nova`, `2 = supernova`, `3 = collapse` in `StellarSimulation.ts` (`KIND_CODE`), `EventEffects.ts` (`SETTINGS`), `stars.glsl.ts` (`aEvent.y`), and `events.glsl.ts` (`uKind`).
- **Shared uniforms are mutated in place**: Materials share uniform wrapper objects from `createSharedUniforms()`; always mutate `.value`, never reassign the object.
- **Delta-time & resource disposal**: Never advance motion by frame count. Dispose every Three.js geometry/material/pass, DOM listener, `ResizeObserver`, media track, and `objectUrl` in `dispose()` / `teardownUniverse()`.
- **Audio async race guard**: `AudioEngine` bumps `generation` in `stopSource()` to discard superseded `useMicrophone()` / `useFile()` requests and prevent leaked mic tracks or object URLs.
- **WebGL 2 & accessibility**: `App.tsx` checks `webgl2` and catches `new Engine(...)` init failures for fallback UI. In `OBSERVE` mode, `.chrome` uses `inert={observe}` and `.observe-exit` toggles `tabIndex` so hidden controls stay non-focusable.
- **Static hosting**: No client-side routes; state is solely `?seed=`. Vite `base` reads `BASE_PATH` (CI sets `/<repo>/` and copies `dist/index.html` to `dist/404.html`).
