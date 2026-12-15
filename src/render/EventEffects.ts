import * as THREE from 'three';
import type { StellarEvent } from '../simulation/StellarSimulation';
import { EVENT_FRAGMENT, EVENT_VERTEX } from './shaders/events.glsl';

interface ActiveEffect {
  event: StellarEvent;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  duration: number;
}

const SETTINGS = {
  supernova: { size: 30, duration: 90, code: 2 },
  nova: { size: 9, duration: 16, code: 1 },
  collapse: { size: 11, duration: 28, code: 3 },
} as const;

/** Visual layer for discrete stellar events, parented to the rotating galaxy frame. */
export class EventEffects {
  private readonly geometry = new THREE.PlaneGeometry(1, 1);
  private readonly effects: ActiveEffect[] = [];

  constructor(
    private readonly parent: THREE.Object3D,
    private readonly shellColors: THREE.Color[],
  ) {}

  spawn(event: StellarEvent) {
    const s = SETTINGS[event.kind];
    const shell = this.shellColors[event.id % this.shellColors.length];
    const material = new THREE.ShaderMaterial({
      vertexShader: EVENT_VERTEX,
      fragmentShader: EVENT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSize: { value: s.size },
        uAge: { value: 0 },
        uKind: { value: s.code },
        uColor: { value: event.kind === 'collapse' ? new THREE.Color(1, 0.6, 0.35) : new THREE.Color(0.85, 0.92, 1.2) },
        uShellColor: { value: shell.clone() },
        uSeed: { value: event.id * 1.37 },
      },
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.position.set(...event.position);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    this.parent.add(mesh);
    this.effects.push({ event, mesh, duration: s.duration });
  }

  update(simTime: number) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      const age = simTime - fx.event.time;
      fx.mesh.material.uniforms.uAge.value = age;
      if (age > fx.duration) {
        fx.mesh.removeFromParent();
        fx.mesh.material.dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const fx of this.effects) {
      fx.mesh.removeFromParent();
      fx.mesh.material.dispose();
    }
    this.effects.length = 0;
    this.geometry.dispose();
  }
}
