import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CONFIG } from '../config/config';

interface Flight {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  /** Goal is re-evaluated every frame so we can chase points inside the rotating galaxy. */
  goal: () => { position: THREE.Vector3; target: THREE.Vector3 };
  t: number;
  duration: number;
  follow: boolean;
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Orbit-style navigation with damping, eased flights home / to stellar events, and an observe drift. */
export class CameraController {
  readonly controls: OrbitControls;
  private flight: Flight | null = null;
  private following: Flight['goal'] | null = null;
  private observe = false;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    dom: HTMLElement,
    private readonly reducedMotion: boolean,
  ) {
    this.controls = new OrbitControls(camera, dom);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.055;
    c.rotateSpeed = 0.45;
    c.zoomSpeed = 0.7;
    c.panSpeed = 0.6;
    c.screenSpacePanning = true;
    c.minDistance = CONFIG.camera.minDistance;
    c.maxDistance = CONFIG.camera.maxDistance;
    c.zoomToCursor = true;
    c.addEventListener('start', this.onUserStart);
    camera.position.set(...CONFIG.camera.home.position);
    c.target.set(...CONFIG.camera.home.target);
    c.update();
  }

  private onUserStart = () => {
    // Any manual input cancels automated movement.
    this.flight = null;
    this.following = null;
  };

  home() {
    const position = new THREE.Vector3(...CONFIG.camera.home.position);
    const target = new THREE.Vector3(...CONFIG.camera.home.target);
    this.fly(() => ({ position, target }), 2.4, false);
  }

  /** Fly towards a moving world-space point and keep tracking it until the user takes over. */
  flyTo(getPoint: () => THREE.Vector3, distance: number) {
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.4, 1).normalize();
    dir.y = Math.max(dir.y, 0.25);
    dir.normalize();
    this.fly(() => {
      const target = getPoint();
      return { target, position: target.clone().addScaledVector(dir, distance) };
    }, 3.2, true);
  }

  private fly(goal: Flight['goal'], duration: number, follow: boolean) {
    this.following = null;
    this.flight = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      goal,
      t: 0,
      duration: this.reducedMotion ? 0.6 : duration,
      follow,
    };
  }

  setObserve(on: boolean) {
    this.observe = on;
    this.controls.autoRotate = on;
    this.controls.autoRotateSpeed = CONFIG.camera.observeAutoRotate * (this.reducedMotion ? 0.4 : 1);
  }

  update(dt: number) {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const k = easeInOutCubic(f.t);
      const g = f.goal();
      this.camera.position.lerpVectors(f.fromPos, g.position, k);
      this.controls.target.lerpVectors(f.fromTarget, g.target, k);
      if (f.t >= 1) {
        this.flight = null;
        if (f.follow) this.following = f.goal;
      }
    } else if (this.following) {
      // Translate the rig with the tracked point; orbiting around it stays free.
      const g = this.following();
      const delta = g.target.clone().sub(this.controls.target);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
    }
    this.controls.enableDamping = !this.flight;
    this.controls.update(this.observe ? dt : undefined);
  }

  dispose() {
    this.controls.removeEventListener('start', this.onUserStart);
    this.controls.dispose();
  }
}
