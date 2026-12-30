import * as THREE from 'three';
import { GpuParticleSystem } from './particles';
import { ProceduralTextures } from './textures';

interface Particle {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  gravity: number;
  fadeStart: number;
}

interface Debris {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface WreckPlume {
  x: number;
  y: number;
  z: number;
  life: number;
  timer: number;
  color?: number;
  fire?: boolean;
}

interface FlashLight {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
}

export class EffectsManager {
  private particles: Particle[] = [];
  private debris: Debris[] = [];
  private rings: ShockRing[] = [];
  private plumes: WreckPlume[] = [];
  private flashes: FlashLight[] = [];
  private debrisGeo = new THREE.BoxGeometry(0.45, 0.35, 0.55);
  private ringGeo = new THREE.RingGeometry(0.8, 1.25, 20);
  private scorchGeo = new THREE.CircleGeometry(1, 14);
  private scorches: THREE.Mesh[] = [];
  private skidMarks: THREE.Mesh[] = [];
  private skidGeo = new THREE.PlaneGeometry(0.32, 0.95);
  private skidMat = new THREE.MeshBasicMaterial({
    color: 0x0b0c0e,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  private bloodDecals: THREE.Mesh[] = [];
  private matCache = new Map<string, THREE.SpriteMaterial>();
  public gpuParticles: GpuParticleSystem;
  private elapsed = 0;

  constructor(private scene: THREE.Scene, private textures: ProceduralTextures) {
    this.gpuParticles = new GpuParticleSystem(scene);
  }

  private getSpriteMat(map: THREE.Texture, color: number, additive: boolean): THREE.SpriteMaterial {
    const key = `${map.uuid}_${color}_${additive ? 1 : 0}`;
    let mat = this.matCache.get(key);
    if (!mat) {
      mat = new THREE.SpriteMaterial({
        map,
        color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      this.matCache.set(key, mat);
    }
    return mat;
  }

  clear() {
    this.particles.forEach((p) => this.scene.remove(p.sprite));
    this.debris.forEach((d) => this.scene.remove(d.mesh));
    this.rings.forEach((r) => this.scene.remove(r.mesh));
    this.flashes.forEach((f) => this.scene.remove(f.light));
    this.scorches.forEach((s) => this.scene.remove(s));
    this.skidMarks.forEach((s) => this.scene.remove(s));
    this.bloodDecals.forEach((b) => this.scene.remove(b));
    this.particles = [];
    this.debris = [];
    this.rings = [];
    this.plumes = [];
    this.flashes = [];
    this.scorches = [];
    this.skidMarks = [];
    this.bloodDecals = [];
    this.gpuParticles.clear();
  }

  private spawnSprite(
    map: THREE.Texture,
    color: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    startScale: number,
    endScale: number,
    gravity = 0,
    additive = false,
    fadeStart = 0.2
  ) {
    if (this.particles.length > 110) {
      const oldest = this.particles.shift();
      if (oldest) this.scene.remove(oldest.sprite);
    }
    // Clone lightweight material only when opacity changes OR share base? Reuse cloned opacity via per-sprite mat? Keep small cap & dispose cleanly.
    const mat = this.getSpriteMat(map, color, additive).clone();
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(startScale);
    this.scene.add(sprite);
    this.particles.push({ sprite, vx, vy, vz, life: maxLife, maxLife, startScale, endScale, gravity, fadeStart });
  }

  // Stylized arcade crimson blood hit burst for soldier combat
  spawnBloodHit(x: number, y: number, z: number, heavy = false) {
    const count = heavy ? 8 : 4;
    for (let i = 0; i < count; i++) {
      this.spawnSprite(
        this.textures.bloodPuff,
        i % 2 === 0 ? 0xcc1818 : 0x8f0d0d,
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.5) * 0.3,
        z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * (heavy ? 7.5 : 4.5),
        1.8 + Math.random() * (heavy ? 4.2 : 2.5),
        (Math.random() - 0.5) * (heavy ? 7.5 : 4.5),
        0.38 + Math.random() * 0.24,
        heavy ? 1.1 : 0.72,
        heavy ? 2.2 : 1.4,
        13,
        false,
        0.35
      );
    }
  }

  // Blood splatter decal on ground beneath defeated soldier
  spawnBloodDecal(x: number, groundY: number, z: number) {
    if (this.bloodDecals.length > 28) {
      const old = this.bloodDecals.shift();
      if (old) this.scene.remove(old);
    }
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8),
      new THREE.MeshBasicMaterial({
        map: this.textures.bloodPuff,
        color: 0xa61111,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = Math.random() * Math.PI * 2;
    decal.position.set(x, groundY + 0.12, z);
    this.scene.add(decal);
    this.bloodDecals.push(decal);
  }

  // Bright sparks for metallic armored vehicle hits
  spawnSparks(x: number, y: number, z: number, count = 6) {
    this.gpuParticles.emitSparks(x, y, z, count * 2, 0xffd166);
    for (let i = 0; i < count; i++) {
      this.spawnSprite(
        this.textures.softGlow,
        i % 2 === 0 ? 0xffe082 : 0xffaa33,
        x,
        y,
        z,
        (Math.random() - 0.5) * 12,
        3 + Math.random() * 7,
        (Math.random() - 0.5) * 12,
        0.2 + Math.random() * 0.14,
        0.85,
        0.2,
        18,
        true
      );
    }
  }

  spawnMuzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3, scale = 2.0) {
    this.gpuParticles.emitMuzzleBurst(pos, dir, scale * 0.65);
    this.spawnSprite(
      this.textures.softGlow,
      0xffd27a,
      pos.x,
      pos.y,
      pos.z,
      dir.x * 2,
      dir.y * 2,
      dir.z * 2,
      0.09,
      scale * 0.85,
      scale * 1.45,
      0,
      true,
      0.1
    );
    this.spawnSprite(
      this.textures.smokePuff,
      0x99958c,
      pos.x + dir.x * 0.4,
      pos.y + dir.y * 0.4,
      pos.z + dir.z * 0.4,
      dir.x * 4,
      1.6 + Math.random() * 1.5,
      dir.z * 4,
      0.45,
      scale * 0.45,
      scale * 1.6,
      0,
      false,
      0.3
    );
  }

  spawnTrail(x: number, y: number, z: number, color = 0xbcb7aa, scale = 1.0) {
    this.spawnSprite(
      this.textures.smokePuff,
      color,
      x,
      y,
      z,
      (Math.random() - 0.5) * 0.8,
      0.8 + Math.random() * 0.6,
      (Math.random() - 0.5) * 0.8,
      0.42,
      scale * 0.6,
      scale * 2.1,
      0,
      false,
      0.1
    );
  }

  spawnImpact(x: number, y: number, z: number, small = true) {
    this.spawnSparks(x, y, z, small ? 3 : 6);
    this.spawnSprite(
      this.textures.smokePuff,
      0x8b8272,
      x,
      y + 0.3,
      z,
      (Math.random() - 0.5) * 1.5,
      2.2,
      (Math.random() - 0.5) * 1.5,
      0.55,
      small ? 1.0 : 2.2,
      small ? 2.8 : 5.2,
      0,
      false
    );
  }

  spawnExplosion(x: number, y: number, z: number, big = false, leaveScorch = true) {
    const scale = big ? 1.55 : 1.0;
    this.gpuParticles.emitExplosionEmbers(x, y, z, big);

    if (this.flashes.length < 2) {
      const pl = new THREE.PointLight(0xff9933, big ? 16 : 10, big ? 56 : 32);
      pl.position.set(x, y + 2.5, z);
      this.scene.add(pl);
      this.flashes.push({ light: pl, life: big ? 0.42 : 0.25, maxLife: big ? 0.42 : 0.25 });
    }

    const fireCount = big ? 12 : 7;
    for (let i = 0; i < fireCount; i++) {
      this.spawnSprite(
        this.textures.softGlow,
        i < 3 ? 0xfff0b0 : i % 2 === 0 ? 0xff7b21 : 0xffaa33,
        x + (Math.random() - 0.5) * 2.2 * scale,
        y + 0.8 + Math.random() * 1.8 * scale,
        z + (Math.random() - 0.5) * 2.2 * scale,
        (Math.random() - 0.5) * 8 * scale,
        (3 + Math.random() * 7) * scale,
        (Math.random() - 0.5) * 8 * scale,
        0.38 + Math.random() * 0.35,
        2.8 * scale,
        (7.5 + Math.random() * 3.5) * scale,
        -2,
        true,
        0.2
      );
    }

    const smokeCount = big ? 9 : 5;
    for (let i = 0; i < smokeCount; i++) {
      this.spawnSprite(
        this.textures.smokePuff,
        i % 2 === 0 ? 0x3b3835 : 0x5c5750,
        x + (Math.random() - 0.5) * 3.5 * scale,
        y + 1.2 + Math.random() * 2.0,
        z + (Math.random() - 0.5) * 3.5 * scale,
        (Math.random() - 0.5) * 3.2,
        (3.2 + Math.random() * 4.5) * scale,
        (Math.random() - 0.5) * 3.2,
        1.1 + Math.random() * 0.9,
        2.6 * scale,
        (8.5 + Math.random() * 4) * scale,
        -0.5,
        false,
        0.25
      );
    }

    const dCount = big ? 10 : 6;
    const dMat = new THREE.MeshStandardMaterial({ color: 0x302e2b, roughness: 0.9 });
    for (let i = 0; i < dCount; i++) {
      if (this.debris.length > 90) {
        const old = this.debris.shift();
        if (old) this.scene.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.debrisGeo, dMat);
      mesh.position.set(x, y + 1.0, z);
      mesh.scale.setScalar((0.5 + Math.random() * 1.1) * scale);
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        vx: (Math.random() - 0.5) * 20 * scale,
        vy: (8 + Math.random() * 14) * scale,
        vz: (Math.random() - 0.5) * 20 * scale,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        life: 1.2 + Math.random() * 0.8,
      });
    }

    const ring = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffc864,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.5, z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0.42, maxLife: 0.42, maxScale: big ? 15 : 9 });

    if (leaveScorch) {
      if (this.scorches.length > 35) {
        const old = this.scorches.shift();
        if (old) this.scene.remove(old);
      }
      const scorch = new THREE.Mesh(
        this.scorchGeo,
        new THREE.MeshBasicMaterial({
          color: 0x181512,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.set(x, y + 0.16, z);
      scorch.scale.setScalar(big ? 4.8 : 2.8);
      this.scene.add(scorch);
      this.scorches.push(scorch);
    }

    if (big) {
      if (this.plumes.length > 10) this.plumes.shift();
      this.plumes.push({ x, y: y + 0.8, z, life: 16, timer: 0 });
    }
  }

  // Billowing white tire smoke during drifting / heavy braking
  spawnTireSmoke(x: number, y: number, z: number, dustColor = 0xe5e7eb) {
    this.spawnSprite(
      this.textures.smokePuff,
      dustColor,
      x + (Math.random() - 0.5) * 0.25,
      y + 0.16,
      z + (Math.random() - 0.5) * 0.25,
      (Math.random() - 0.5) * 1.4,
      0.85 + Math.random() * 0.85,
      (Math.random() - 0.5) * 1.4,
      0.62 + Math.random() * 0.25,
      0.55,
      2.35,
      -0.25,
      false,
      0.18
    );
  }

  // Persistent dark rubber skid-mark strip laid behind rear tires on road
  spawnSkidMark(x: number, groundY: number, z: number, yaw: number) {
    if (this.skidMarks.length > 140) {
      const old = this.skidMarks.shift();
      if (old) this.scene.remove(old);
    }
    const m = new THREE.Mesh(this.skidGeo, this.skidMat);
    m.rotation.order = 'YXZ';
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = yaw;
    m.position.set(x, groundY + 0.055, z);
    this.scene.add(m);
    this.skidMarks.push(m);
  }

  addAmbientFirePlume(x: number, y: number, z: number, duration = 9999) {
    this.plumes.push({ x, y, z, life: duration, timer: Math.random() * 0.4, color: 0x2d2b29, fire: true });
  }

  addRedSmokePlume(x: number, y: number, z: number, duration = 9999) {
    this.plumes.push({ x, y, z, life: duration, timer: Math.random() * 0.3, color: 0xdc2626, fire: false });
  }

  update(dt: number, camPos?: THREE.Vector3) {
    this.elapsed += dt;
    if (camPos) {
      this.gpuParticles.update(dt, this.elapsed, camPos);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.sprite);
        (p.sprite.material as THREE.SpriteMaterial).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.sprite.scale.setScalar(sc);
      const alpha = t > p.fadeStart ? 1 - (t - p.fadeStart) / (1 - p.fadeStart) : 1;
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, alpha * 0.92);
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= 26 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.MeshBasicMaterial).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + r.maxScale * t);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.light);
        this.flashes.splice(i, 1);
        continue;
      }
      f.light.intensity = (f.life / f.maxLife) * 18;
    }

    for (let i = this.plumes.length - 1; i >= 0; i--) {
      const pl = this.plumes[i];
      pl.life -= dt;
      if (pl.life <= 0) {
        this.plumes.splice(i, 1);
        continue;
      }
      pl.timer -= dt;
      if (pl.timer <= 0) {
        pl.timer = 0.48 + Math.random() * 0.28;
        this.spawnSprite(
          this.textures.smokePuff,
          pl.color ?? 0x2d2b29,
          pl.x + (Math.random() - 0.5) * 1.4,
          pl.y + 0.8,
          pl.z + (Math.random() - 0.5) * 1.4,
          0.9 + (Math.random() - 0.5) * 0.9,
          pl.fire === false ? 7.5 + Math.random() * 2.5 : 4.2 + Math.random() * 1.8,
          (Math.random() - 0.5) * 0.8,
          pl.fire === false ? 3.2 : 2.2,
          pl.fire === false ? 2.4 : 2.0,
          pl.fire === false ? 8.5 : 6.8,
          0,
          false,
          0.35
        );
        if (pl.fire !== false && Math.random() < 0.72) {
          this.spawnSprite(
            this.textures.softGlow,
            Math.random() < 0.5 ? 0xff7b21 : 0xffbb33,
            pl.x + (Math.random() - 0.5) * 0.9,
            pl.y + 0.5,
            pl.z + (Math.random() - 0.5) * 0.9,
            (Math.random() - 0.5) * 0.8,
            2.6,
            (Math.random() - 0.5) * 0.8,
            0.48,
            2.2,
            0.8,
            0,
            true,
            0.15
          );
        }
      }
    }
  }
}
