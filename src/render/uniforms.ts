import * as THREE from 'three';

/**
 * Uniform objects shared by reference across every material, so the engine updates
 * time/audio/camera state once per frame for the whole universe.
 */
export function createSharedUniforms() {
  return {
    uTime: { value: 0 },
    uAudio: { value: new THREE.Vector3() },
    uScale: { value: 800 },
    uPixelRatio: { value: 1 },
    uTwinkle: { value: 1 },
    uCamRight: { value: new THREE.Vector3(1, 0, 0) },
    uCamUp: { value: new THREE.Vector3(0, 1, 0) },
    uCamPosLocal: { value: new THREE.Vector3() },
  };
}

export type SharedUniforms = ReturnType<typeof createSharedUniforms>;
