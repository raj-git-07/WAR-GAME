import * as THREE from 'three';

/**
 * GPU-Accelerated Ring-Buffer Particle System (single THREE.Points draw call!)
 * Supports fire bursts, spark showers, smoke puffs, embers, and swirling ambient world motes.
 */
const MAX_PARTICLES = 1800;

export interface EmitOptions {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  color: number;
  colorEnd?: number;
  size?: number;
  sizeEnd?: number;
  life?: number;
  gravity?: number;
  drag?: number;
}

export class GpuParticleSystem {
  private points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private cursor = 0;

  private positions = new Float32Array(MAX_PARTICLES * 3);
  private velocities = new Float32Array(MAX_PARTICLES * 3);
  private colors = new Float32Array(MAX_PARTICLES * 3);
  private colorStarts = new Float32Array(MAX_PARTICLES * 3);
  private colorEnds = new Float32Array(MAX_PARTICLES * 3);
  private sizes = new Float32Array(MAX_PARTICLES);
  private sizeStarts = new Float32Array(MAX_PARTICLES);
  private sizeEnds = new Float32Array(MAX_PARTICLES);
  private alphas = new Float32Array(MAX_PARTICLES);
  private ages = new Float32Array(MAX_PARTICLES);
  private lifes = new Float32Array(MAX_PARTICLES);
  private gravities = new Float32Array(MAX_PARTICLES);
  private drags = new Float32Array(MAX_PARTICLES);

  private tmpColor = new THREE.Color();

  // Ambient atmospheric particle cloud following the camera
  private ambientPoints: THREE.Points;
  private ambientPos: Float32Array;
  private ambientMat: THREE.PointsMaterial;
  private readonly ambientCount = 260;

  constructor(private scene: THREE.Scene) {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (340.0 / max(1.0, -mv.z)), 1.5, 96.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(vColor * (1.2 + glow * 0.9), glow * vAlpha);
        }
      `,
    });

    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this.scene.add(this.points);

    // Ambient floating dust motes / fireflies / embers
    this.ambientPos = new Float32Array(this.ambientCount * 3);
    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPos[i * 3] = (Math.random() - 0.5) * 90;
      this.ambientPos[i * 3 + 1] = 1 + Math.random() * 24;
      this.ambientPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const aGeo = new THREE.BufferGeometry();
    aGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPos, 3));
    this.ambientMat = new THREE.PointsMaterial({
      color: 0xffe4a8,
      size: 0.42,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(aGeo, this.ambientMat);
    this.ambientPoints.frustumCulled = false;
    this.scene.add(this.ambientPoints);
  }

  emit(opts: EmitOptions) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    const i3 = i * 3;
    this.positions[i3] = opts.x;
    this.positions[i3 + 1] = opts.y;
    this.positions[i3 + 2] = opts.z;

    this.velocities[i3] = opts.vx ?? 0;
    this.velocities[i3 + 1] = opts.vy ?? 0;
    this.velocities[i3 + 2] = opts.vz ?? 0;

    this.tmpColor.setHex(opts.color);
    this.colorStarts[i3] = this.tmpColor.r;
    this.colorStarts[i3 + 1] = this.tmpColor.g;
    this.colorStarts[i3 + 2] = this.tmpColor.b;
    this.colors[i3] = this.tmpColor.r;
    this.colors[i3 + 1] = this.tmpColor.g;
    this.colors[i3 + 2] = this.tmpColor.b;

    this.tmpColor.setHex(opts.colorEnd ?? opts.color);
    this.colorEnds[i3] = this.tmpColor.r;
    this.colorEnds[i3 + 1] = this.tmpColor.g;
    this.colorEnds[i3 + 2] = this.tmpColor.b;

    this.sizeStarts[i] = opts.size ?? 1.2;
    this.sizeEnds[i] = opts.sizeEnd ?? 0.2;
    this.sizes[i] = this.sizeStarts[i];
    this.ages[i] = 0;
    this.lifes[i] = opts.life ?? 0.55;
    this.gravities[i] = opts.gravity ?? 0;
    this.drags[i] = opts.drag ?? 0.96;
    this.alphas[i] = 1;
  }

  emitSparks(x: number, y: number, z: number, count = 18, color = 0xffd166) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 16;
      this.emit({
        x, y, z,
        vx: Math.cos(a) * spd,
        vy: 3 + Math.random() * 11,
        vz: Math.sin(a) * spd,
        color: i % 3 === 0 ? 0xffffff : color,
        colorEnd: 0xff4500,
        size: 0.65 + Math.random() * 0.55,
        sizeEnd: 0.1,
        life: 0.28 + Math.random() * 0.36,
        gravity: 20,
        drag: 0.96,
      });
    }
  }

  emitExplosionEmbers(x: number, y: number, z: number, big = false) {
    const count = big ? 64 : 32;
    const scale = big ? 1.5 : 1.0;
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.55;
      const spd = (8 + Math.random() * 24) * scale;
      this.emit({
        x: x + (Math.random() - 0.5) * 1.4,
        y: y + 0.6 + Math.random() * 1.0,
        z: z + (Math.random() - 0.5) * 1.4,
        vx: Math.cos(theta) * Math.sin(phi) * spd,
        vy: Math.cos(phi) * spd * 0.85 + 2,
        vz: Math.sin(theta) * Math.sin(phi) * spd,
        color: i < 10 ? 0xfff5c0 : i % 2 === 0 ? 0xff9933 : 0xff5500,
        colorEnd: 0x3b1205,
        size: (1.4 + Math.random() * 1.6) * scale,
        sizeEnd: 0.15,
        life: 0.45 + Math.random() * 0.75,
        gravity: 14,
        drag: 0.95,
      });
    }
  }

  emitMuzzleBurst(pos: THREE.Vector3, dir: THREE.Vector3, scale = 1.0) {
    for (let i = 0; i < 8; i++) {
      this.emit({
        x: pos.x, y: pos.y, z: pos.z,
        vx: dir.x * (12 + Math.random() * 16) + (Math.random() - 0.5) * 4,
        vy: dir.y * (12 + Math.random() * 16) + (Math.random() - 0.5) * 4,
        vz: dir.z * (12 + Math.random() * 16) + (Math.random() - 0.5) * 4,
        color: i < 3 ? 0xffffff : 0xffcc55,
        colorEnd: 0xff5500,
        size: (0.7 + Math.random() * 0.7) * scale,
        sizeEnd: 0.1,
        life: 0.12 + Math.random() * 0.14,
        gravity: 4,
        drag: 0.92,
      });
    }
  }

  setAmbientTheme(isNight: boolean, isDesert: boolean) {
    if (isNight) {
      this.ambientMat.color.setHex(0x67e8f9);
      this.ambientMat.opacity = 0.65;
      this.ambientMat.size = 0.55;
    } else if (isDesert) {
      this.ambientMat.color.setHex(0xfde68a);
      this.ambientMat.opacity = 0.42;
      this.ambientMat.size = 0.52;
    } else {
      this.ambientMat.color.setHex(0xfffbeb);
      this.ambientMat.opacity = 0.34;
      this.ambientMat.size = 0.38;
    }
  }

  clear() {
    this.alphas.fill(0);
    this.lifes.fill(0);
    this.ages.fill(0);
    this.cursor = 0;
    (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number, elapsed: number, camPos: THREE.Vector3) {
    let anyActive = false;
    const dampBase = Math.min(1, dt * 60);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const life = this.lifes[i];
      if (life <= 0) continue;
      const age = this.ages[i] + dt;
      if (age >= life) {
        this.lifes[i] = 0;
        this.alphas[i] = 0;
        anyActive = true;
        continue;
      }
      anyActive = true;
      this.ages[i] = age;
      const t = age / life;
      const i3 = i * 3;
      const drag = Math.pow(this.drags[i], dampBase);

      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag - this.gravities[i] * dt;
      this.velocities[i3 + 2] *= drag;

      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

      this.colors[i3] = this.colorStarts[i3] + (this.colorEnds[i3] - this.colorStarts[i3]) * t;
      this.colors[i3 + 1] = this.colorStarts[i3 + 1] + (this.colorEnds[i3 + 1] - this.colorStarts[i3 + 1]) * t;
      this.colors[i3 + 2] = this.colorStarts[i3 + 2] + (this.colorEnds[i3 + 2] - this.colorStarts[i3 + 2]) * t;

      this.sizes[i] = this.sizeStarts[i] + (this.sizeEnds[i] - this.sizeStarts[i]) * t;
      this.alphas[i] = Math.sin(Math.min(1, t * 5) * (Math.PI / 2)) * (1 - t);
    }

    if (anyActive) {
      (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
      (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }

    // Wrap swirling ambient atmospheric motes around the camera
    const aPos = this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.ambientCount; i++) {
      let x = this.ambientPos[i * 3] + Math.sin(elapsed * 0.45 + i) * 1.1 * dt;
      let y = this.ambientPos[i * 3 + 1] + Math.cos(elapsed * 0.65 + i * 1.3) * 0.6 * dt;
      let z = this.ambientPos[i * 3 + 2] + 0.9 * dt;
      if (x - camPos.x > 45) x -= 90;
      else if (x - camPos.x < -45) x += 90;
      if (z - camPos.z > 45) z -= 90;
      else if (z - camPos.z < -45) z += 90;
      if (y > 28) y = 2;
      if (y < 1.5) y = 26;
      this.ambientPos[i * 3] = x;
      this.ambientPos[i * 3 + 1] = y;
      this.ambientPos[i * 3 + 2] = z;
    }
    aPos.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points);
    this.scene.remove(this.ambientPoints);
    this.geo.dispose();
    this.ambientPoints.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.ambientMat.dispose();
  }
}
