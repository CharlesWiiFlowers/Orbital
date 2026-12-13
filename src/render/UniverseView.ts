import * as THREE from 'three';
import type { Cloud, UniverseSpec } from '../universe/types';
import { CONFIG } from '../config/config';
import { hexToRGB } from '../core/color';
import type { SharedUniforms } from './uniforms';
import { FIELD_FRAGMENT, FIELD_VERTEX, STAR_FRAGMENT, STAR_VERTEX } from './shaders/stars.glsl';
import { CLOUD_VERTEX, DUST_FRAGMENT, HAZE_FRAGMENT, NEBULA_FRAGMENT } from './shaders/clouds.glsl';
import { SKY_FRAGMENT, SKY_VERTEX } from './shaders/sky.glsl';
import { DISTANT_FRAGMENT, DISTANT_VERTEX } from './shaders/distant.glsl';

/**
 * Turns a UniverseSpec into Three.js objects. Owns every GPU resource it creates and
 * releases them in dispose().
 */
export class UniverseView {
  readonly root = new THREE.Group();
  /** Rotating galactic frame: stars, clouds and stellar events live here. */
  readonly galaxy = new THREE.Group();
  /** Fixed inclination of the galactic plane; the galaxy spins inside it. */
  private readonly tilt = new THREE.Group();
  readonly starGeometry: THREE.BufferGeometry;
  readonly eventAttribute: THREE.BufferAttribute;

  constructor(
    readonly spec: UniverseSpec,
    private readonly shared: SharedUniforms,
  ) {
    const [tx, ty, tz] = spec.galaxy.tilt;
    this.tilt.rotation.set(tx, ty, tz);
    this.tilt.add(this.galaxy);
    this.root.add(this.tilt);

    this.root.add(this.buildSky());
    this.root.add(this.buildField());
    this.root.add(this.buildDistant());

    const { geometry, points, eventAttribute } = this.buildStars();
    this.starGeometry = geometry;
    this.eventAttribute = eventAttribute;
    this.galaxy.add(points);
    this.galaxy.add(this.buildClouds(spec.dust, DUST_FRAGMENT, THREE.NormalBlending, 1, 1.3));
    this.galaxy.add(this.buildClouds(spec.haze, HAZE_FRAGMENT, THREE.AdditiveBlending, 2, 1));
    this.galaxy.add(this.buildClouds(spec.nebulae, NEBULA_FRAGMENT, THREE.AdditiveBlending, 3, 1.25, 0.12));
    this.galaxy.add(this.buildClouds(spec.veils, NEBULA_FRAGMENT, THREE.AdditiveBlending, -3, 1, 0.05));
  }

  update(dt: number, rotationScale: number) {
    this.galaxy.rotation.y += dt * CONFIG.galaxy.rotationSpeed * this.spec.galaxy.spin * -1 * rotationScale;
  }

  private buildSky(): THREE.Mesh {
    const { palette, skyOffset, skyBandNormal } = this.spec;
    const material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: this.shared.uTime,
        uAudio: this.shared.uAudio,
        uOffset: { value: new THREE.Vector3(...skyOffset) },
        uBandNormal: { value: new THREE.Vector3(...skyBandNormal) },
        uBase: { value: new THREE.Color(...hexToRGB(palette.sky[0])).multiplyScalar(0.55) },
        uBand: { value: new THREE.Color(...hexToRGB(palette.sky[1])).multiplyScalar(0.28) },
        uSecondary: { value: new THREE.Color(...hexToRGB(palette.sky[2])).multiplyScalar(0.3) },
      },
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), material);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildField(): THREE.Points {
    const f = this.spec.field;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(f.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(f.colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(f.sizes, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(f.seeds, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: FIELD_VERTEX,
      fragmentShader: FIELD_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.shared.uTime,
        uPixelRatio: this.shared.uPixelRatio,
        uTwinkle: this.shared.uTwinkle,
        uAudio: this.shared.uAudio,
      },
    });
    const points = new THREE.Points(geometry, material);
    points.renderOrder = -5;
    points.frustumCulled = false;
    return points;
  }

  private buildDistant(): THREE.Mesh {
    const list = this.spec.distantGalaxies;
    const geometry = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.instanceCount = list.length;
    const center = new Float32Array(list.length * 3);
    const size = new Float32Array(list.length);
    const color = new Float32Array(list.length * 3);
    const shape = new Float32Array(list.length * 4);
    const seed = new Float32Array(list.length);
    list.forEach((g, i) => {
      center.set(g.position, i * 3);
      size[i] = g.size;
      color.set(g.color, i * 3);
      shape.set([g.kind, g.inclination, g.rotation, g.arms], i * 4);
      seed[i] = g.seed;
    });
    geometry.setAttribute('iCenter', new THREE.InstancedBufferAttribute(center, 3));
    geometry.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 1));
    geometry.setAttribute('iColor', new THREE.InstancedBufferAttribute(color, 3));
    geometry.setAttribute('iShape', new THREE.InstancedBufferAttribute(shape, 4));
    geometry.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 1));
    quad.dispose();
    const material = new THREE.ShaderMaterial({
      vertexShader: DISTANT_VERTEX,
      fragmentShader: DISTANT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.shared.uTime },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = -4;
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildStars() {
    const s = this.spec.stars;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(s.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(s.colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(s.sizes, 1));
    geometry.setAttribute('aLife', new THREE.BufferAttribute(s.life, 4));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(s.seeds, 1));
    const eventAttribute = new THREE.BufferAttribute(new Float32Array(s.count * 2), 2);
    eventAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aEvent', eventAttribute);
    geometry.setDrawRange(0, s.count);
    const material = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.shared.uTime,
        uScale: this.shared.uScale,
        uTwinkle: this.shared.uTwinkle,
        uAudio: this.shared.uAudio,
        uBrightness: { value: 0.21 },
      },
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return { geometry, points, eventAttribute };
  }

  private buildClouds(
    clouds: Cloud[],
    fragmentShader: string,
    blending: THREE.Blending,
    renderOrder: number,
    opacity: number,
    bassExpand = 0,
  ): THREE.Mesh {
    const geometry = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.instanceCount = clouds.length;
    const n = clouds.length;
    const center = new Float32Array(n * 3);
    const scale = new Float32Array(n);
    const colorA = new Float32Array(n * 3);
    const colorB = new Float32Array(n * 3);
    const intensity = new Float32Array(n);
    const seed = new Float32Array(n);
    const stretch = new Float32Array(n);
    clouds.forEach((c, i) => {
      center.set(c.position, i * 3);
      scale[i] = c.scale;
      colorA.set(c.colorA, i * 3);
      colorB.set(c.colorB, i * 3);
      intensity[i] = c.intensity;
      seed[i] = c.seed;
      stretch[i] = c.stretch;
    });
    geometry.setAttribute('iCenter', new THREE.InstancedBufferAttribute(center, 3));
    geometry.setAttribute('iScale', new THREE.InstancedBufferAttribute(scale, 1));
    geometry.setAttribute('iColorA', new THREE.InstancedBufferAttribute(colorA, 3));
    geometry.setAttribute('iColorB', new THREE.InstancedBufferAttribute(colorB, 3));
    geometry.setAttribute('iIntensity', new THREE.InstancedBufferAttribute(intensity, 1));
    geometry.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geometry.setAttribute('iStretch', new THREE.InstancedBufferAttribute(stretch, 1));
    quad.dispose();
    const material = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending,
      uniforms: {
        uTime: this.shared.uTime,
        uAudio: this.shared.uAudio,
        uCamRight: this.shared.uCamRight,
        uCamUp: this.shared.uCamUp,
        uCamPosLocal: this.shared.uCamPosLocal,
        uOpacity: { value: opacity },
        uBassExpand: { value: bassExpand },
      },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    return mesh;
  }

  dispose() {
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
    this.root.removeFromParent();
  }
}
