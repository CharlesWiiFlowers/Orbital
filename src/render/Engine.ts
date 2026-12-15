import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CONFIG } from '../config/config';
import { hexToRGB } from '../core/color';
import { generateUniverse } from '../universe/generate';
import type { UniverseSpec } from '../universe/types';
import { StellarSimulation, type StellarEvent } from '../simulation/StellarSimulation';
import { CameraController } from '../camera/CameraController';
import { AudioEngine } from '../audio/AudioEngine';
import { createSharedUniforms } from './uniforms';
import { UniverseView } from './UniverseView';
import { EventEffects } from './EventEffects';
import { GRADE_SHADER } from './shaders/grade.glsl';

export interface EngineCallbacks {
  onUniverse?: (spec: UniverseSpec) => void;
  onEvent?: (event: StellarEvent) => void;
  /** Low-frequency status pulse (≈4 Hz) for the HUD. */
  onStatus?: (status: EngineStatus) => void;
}

export interface EngineStatus {
  simTime: number;
  fps: number;
  distance: number;
  audio: { bass: number; mid: number; treble: number };
}

export interface EngineOptions {
  reducedMotion: boolean;
  quality: number;
}

/** Owns the renderer, the frame loop and the lifetime of all subsystems. */
export class Engine {
  readonly audio = new AudioEngine();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  private readonly cameraCtl: CameraController;
  private readonly shared = createSharedUniforms();
  private readonly resizeObserver: ResizeObserver;

  private view: UniverseView | null = null;
  private sim: StellarSimulation | null = null;
  private effects: EventEffects | null = null;
  private frame = 0;
  private last = 0;
  private statusTimer = 0;
  private fpsAccum = { frames: 0, time: 0, fps: 60 };
  private pixelRatio: number;
  private slowTime = 0;
  private fade = { value: 0, target: 1, speed: 0.45 };
  private pendingSeed: string | null = null;
  private disposed = false;

  constructor(
    private readonly container: HTMLElement,
    private readonly options: EngineOptions,
    private readonly callbacks: EngineCallbacks = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x020206, 1);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, CONFIG.render.maxPixelRatio) * (options.quality < 0.8 ? 0.8 : 1);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.domElement.className = 'orbital-canvas';
    container.appendChild(this.renderer.domElement);

    const { fov, near, far, bloom } = CONFIG.render;
    this.camera = new THREE.PerspectiveCamera(fov, 1, near, far);
    this.cameraCtl = new CameraController(this.camera, this.renderer.domElement, options.reducedMotion);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom.strength, bloom.radius, bloom.threshold);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GRADE_SHADER);
    this.composer.addPass(this.grade);

    this.shared.uTwinkle.value = options.reducedMotion ? 0.25 : 1;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  start() {
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Build a universe. If one already exists, cross-fade through black. */
  setUniverse(seed: string) {
    if (!this.view) {
      this.buildUniverse(seed);
      return;
    }
    this.pendingSeed = seed;
    this.fade.target = 0;
    this.fade.speed = 2.6;
  }

  private buildUniverse(seed: string) {
    this.teardownUniverse();
    const spec = generateUniverse(seed, { quality: this.options.quality });
    const view = new UniverseView(spec, this.shared);
    this.scene.add(view.root);
    const shellColors = [...spec.palette.nebula, spec.palette.accent].map((h) => new THREE.Color(...hexToRGB(h)));
    this.effects = new EventEffects(view.galaxy, shellColors);
    this.sim = new StellarSimulation(spec.stars, view.eventAttribute, seed, (e) => {
      this.effects?.spawn(e);
      this.callbacks.onEvent?.(e);
    });
    this.view = view;
    this.fade.target = 1;
    this.fade.speed = 0.45;
    this.callbacks.onUniverse?.(spec);
    if (import.meta.env.DEV) (window as unknown as { __orbital: unknown }).__orbital = { engine: this, camera: this.camera, controls: this.cameraCtl.controls };
  }

  private teardownUniverse() {
    this.effects?.dispose();
    this.view?.dispose();
    this.effects = null;
    this.view = null;
    this.sim = null;
  }

  resetView() {
    this.cameraCtl.home();
  }

  /** Fly to a stellar event and keep it centred as the galaxy turns. */
  focusEvent(event: StellarEvent) {
    const view = this.view;
    if (!view) return;
    const local = new THREE.Vector3(...event.position);
    const distance = event.kind === 'supernova' ? 34 : 18;
    this.cameraCtl.flyTo(() => view.galaxy.localToWorld(local.clone()), distance);
  }

  setObserve(on: boolean) {
    this.cameraCtl.setObserve(on);
  }

  triggerEvent() {
    this.sim?.trigger();
  }

  private onVisibility = () => {
    // Avoid a giant delta after the tab was hidden.
    this.last = performance.now();
  };

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.bloom.resolution.set((w * this.pixelRatio) / 2, (h * this.pixelRatio) / 2);
    this.shared.uPixelRatio.value = this.pixelRatio;
    this.shared.uScale.value = (h * this.pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  }

  /** Drop resolution gradually if the device can't keep up. */
  private adaptQuality(dt: number) {
    this.fpsAccum.frames++;
    this.fpsAccum.time += dt;
    if (this.fpsAccum.time >= 1) {
      this.fpsAccum.fps = this.fpsAccum.frames / this.fpsAccum.time;
      this.fpsAccum.frames = 0;
      this.fpsAccum.time = 0;
      if (this.fpsAccum.fps < 38) this.slowTime++;
      else this.slowTime = 0;
      if (this.slowTime >= 3 && this.pixelRatio > 0.6) {
        this.pixelRatio = Math.max(0.6, this.pixelRatio - 0.2);
        this.slowTime = 0;
        this.resize();
      }
    }
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.adaptQuality(dt);

    // Fade / pending regeneration.
    const f = this.fade;
    f.value += Math.sign(f.target - f.value) * Math.min(Math.abs(f.target - f.value), dt * f.speed);
    if (this.pendingSeed && f.value <= 0.001) {
      const seed = this.pendingSeed;
      this.pendingSeed = null;
      this.buildUniverse(seed);
    }
    this.grade.uniforms.uFade.value = f.value * f.value * (3 - 2 * f.value);

    this.audio.update(dt);
    const lv = this.audio.levels;
    this.shared.uAudio.value.set(lv.bass, lv.mid, lv.treble);

    if (this.sim && this.view && this.effects) {
      this.sim.update(dt * CONFIG.simulation.timeScale);
      this.shared.uTime.value = this.sim.time;
      this.view.update(dt, this.options.reducedMotion ? 0.5 : 1);
      this.effects.update(this.sim.time);
    }

    this.cameraCtl.update(dt);
    this.updateCameraUniforms();
    this.grade.uniforms.uTime.value = this.options.reducedMotion ? 0 : now / 1000;
    this.bloom.strength = CONFIG.render.bloom.strength * (1 + lv.bass * 0.18);
    this.composer.render(dt);

    this.statusTimer += dt;
    if (this.statusTimer > 0.25 && this.callbacks.onStatus) {
      this.statusTimer = 0;
      this.callbacks.onStatus({
        simTime: this.sim?.time ?? 0,
        fps: this.fpsAccum.fps,
        distance: this.camera.position.distanceTo(this.cameraCtl.controls.target),
        audio: { ...lv },
      });
    }
  };

  private readonly tmpQuat = new THREE.Quaternion();
  private updateCameraUniforms() {
    if (!this.view) return;
    const g = this.view.galaxy;
    g.updateWorldMatrix(true, false);
    g.getWorldQuaternion(this.tmpQuat).invert();
    this.tmpQuat.multiply(this.camera.quaternion);
    this.shared.uCamRight.value.set(1, 0, 0).applyQuaternion(this.tmpQuat);
    this.shared.uCamUp.value.set(0, 1, 0).applyQuaternion(this.tmpQuat);
    this.shared.uCamPosLocal.value.copy(this.camera.position);
    g.worldToLocal(this.shared.uCamPosLocal.value);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver.disconnect();
    this.teardownUniverse();
    this.cameraCtl.dispose();
    this.audio.dispose();
    this.composer.dispose();
    this.bloom.dispose();
    this.grade.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
