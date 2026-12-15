# ORBITAL

> Every universe begins somewhere.

ORBITAL is a procedural universe that runs entirely in the browser. Each seed generates a different spiral galaxy, with nebulae, dust lanes, a background sky, distant galaxies and stars that evolve over time. Stars brighten, pulse, swell into giants and sometimes end as novae, supernovae or collapses. The simulation keeps running whether or not you interact with it.

Built with React, TypeScript, Vite, Three.js (WebGL and GLSL) and the Web Audio API. It has no backend, no secrets and no tracking.

## Running locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # deterministic-generation tests
npm run build      # type-check and production build to dist/
npm run preview    # serve the production build
```

## Using it

| Input | Action |
| --- | --- |
| Drag / right-drag | Orbit / pan |
| Scroll / pinch | Zoom (toward the cursor) |
| `N` | New universe (random seed) |
| `H` | Fly back to the home view |
| `O` / `Esc` | Enter / leave OBSERVE mode |
| `A` | Audio panel |
| `F` | Fullscreen |

- **Seeds:** type a seed into the seed field and press Enter. The current seed is stored in the URL (`?seed=KX7P-2M4Q`), so you can share a universe as a link.
- **Transients:** stellar events appear in the lower-left log. Click one to fly the camera to it.
- **OBSERVE:** hides the interface and slowly drifts the camera. The universe keeps evolving. Move the mouse to show the exit button, or press `Esc`.
- **Audio (optional):** use a microphone (the browser asks for permission) or a local audio file. Bass makes nebulae swell and sends ripples through the disk. Midrange raises stellar luminosity. Treble adds shimmer to fine detail. A sensitivity slider and an Off option are included.
- **Reduced motion:** if the OS requests reduced motion, ORBITAL reduces twinkle, halves animation speed, shortens camera flights, slows observation drift and stops film grain.

## Architecture

```
src/
  config/      tuning values (counts, camera, bloom, simulation speed, audio)
  core/        seeded RNG and colour/blackbody utilities
  universe/    deterministic generation: UniverseSpec from a seed (no Three.js)
  render/      Engine (renderer, post-processing, loop), UniverseView, event effects, GLSL shaders
  simulation/  stellar evolution clock and transient event scheduling
  camera/      OrbitControls wrapper with damped, eased flights and observation drift
  audio/       Web Audio analysis into smoothed bass/mid/treble levels
  ui/          React overlay: HUD, controls, audio panel, event log
```

- Generation builds plain typed arrays from forked random streams, so changing one subsystem does not shift the rest of a seed.
- Star lifecycles (brightening, pulsation, giant phase, death) run on the GPU from per-star attributes. The CPU only schedules the rare dramatic events.
- Every update uses delta time. GPU and audio resources are disposed when a universe is replaced or the app unmounts. Pixel ratio drops automatically if the frame rate stays low.

## Deploying to GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds and deploys on every push to `main`.

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`, or run the workflow manually from the **Actions** tab.
3. The site is published at `https://<owner>.github.io/<repo>/`.

Vite's `base` comes from the `BASE_PATH` environment variable. The workflow sets it to `/<repo>/`, and it defaults to `/` for local development. ORBITAL has no client-side routes, and its only state is the `?seed=` query parameter, so refreshing any URL serves the same `index.html`. The workflow also copies `index.html` to `404.html` as a fallback.

To build for a custom domain or a user site (`<owner>.github.io`), set `BASE_PATH=/`.

## License

See [LICENSE](LICENSE).
