import * as THREE from 'three';
import { BattlefieldId, EnvTime, WeatherMode } from '../types';
import {
  createJerseyBarrierGeometry,
  createProceduralBoulderGeometry,
  createProceduralCommStation,
} from './procedural';
import { ProceduralTextures } from './textures';

export const WORLD_SIZE = 1100;
export const PLAY_BOUND = 460;
export const WATER_LEVEL = -1.6;

export interface StaticCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  baseY: number;
}

export interface DestructibleProp {
  id: number;
  kind: 'barrel' | 'crate' | 'radar' | 'tower';
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  isObjective?: boolean;
  explosive?: boolean;
}

export interface BattlefieldMeta {
  id: BattlefieldId;
  name: string;
  tag: string;
  defaultEnv: EnvTime;
  desc: string;
}

export const BATTLEFIELDS: BattlefieldMeta[] = [
  { id: 'monsoon', name: 'MONSOON VALLEY', tag: 'DAY · RIVER', defaultEnv: 'day', desc: 'Lush highland valley, 3 bridges, paved military highway & watchtowers.' },
  { id: 'desert', name: 'IRON DESERT', tag: 'SUNSET · DUNES', defaultEnv: 'day', desc: 'Golden-hour sand dunes, sandstone mesas, desert highway & oasis base.' },
  { id: 'urban', name: 'URBAN CROSSROADS', tag: 'GTA CITY · DAY', defaultEnv: 'day', desc: 'Multi-lane city streets, sidewalks, crosswalks, high-rises & parked armor.' },
  { id: 'midnight', name: 'MIDNIGHT OUTPOST', tag: 'NIGHT · STEALTH', defaultEnv: 'night', desc: 'Starlit mountain valley, glowing streetlamps, spotlights & bright tracers.' },
];

export interface ZipLineDef {
  x1: number; y1: number; z1: number;
  x2: number; y2: number; z2: number;
}

export interface BattlefieldWorld {
  group: THREE.Group;
  mapId: BattlefieldId;
  railwayZ: number;
  zipLines: ZipLineDef[];
  crossingGates: THREE.Object3D[];
  crossingBeacons: THREE.MeshBasicMaterial[];
  trafficLightState: { phase: 'green' | 'yellow' | 'red'; timer: number; zPositions: number[] };
  colliders: StaticCollider[];
  destructibles: DestructibleProp[];
  spotlights: THREE.Object3D[];
  nightLights: THREE.Light[];
  nightEmissives: THREE.MeshStandardMaterial[];
  skyMat: THREE.ShaderMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  stars: THREE.Points;
  clouds: THREE.Group;
  sunDisc: THREE.Mesh;
  moonDisc: THREE.Mesh;
  waterMesh: THREE.Mesh;
  radarDishes: THREE.Object3D[];
  flagMeshes: THREE.Mesh[];
  turbineRotors: THREE.Object3D[];
  cargoPlane: THREE.Object3D;
  getHeight: (x: number, z: number) => number;
  getRawTerrainHeight: (x: number, z: number) => number;
  getNormal: (x: number, z: number, out?: THREE.Vector3) => THREE.Vector3;
  isOnBridge: (x: number, z: number) => boolean;
  setEnvTime: (time: EnvTime, scene: THREE.Scene) => void;
  setWeather: (weather: WeatherMode, scene: THREE.Scene) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: (scene: THREE.Scene) => void;
}

function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.02;
    amp *= 0.48;
  }
  return val;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function riverCenterZ(x: number, mapId: BattlefieldId = 'monsoon'): number {
  if (mapId === 'urban' || mapId === 'desert') return 9999; // No full river on urban/desert
  return Math.sin(x * 0.0155) * 18;
}

export function createTerrainSamplers(mapId: BattlefieldId) {
  const isOnBridge = (x: number, z: number): boolean => {
    if (mapId === 'urban' || mapId === 'desert') return false;
    if (Math.abs(x) <= 9.5 && Math.abs(z) <= 28) return true;
    const rzW = riverCenterZ(-126, mapId);
    if (Math.abs(x + 126) <= 7.5 && Math.abs(z - rzW) <= 26) return true;
    const rzE = riverCenterZ(126, mapId);
    if (Math.abs(x - 126) <= 7.5 && Math.abs(z - rzE) <= 26) return true;
    return false;
  };

  const getRawTerrainHeight = (x: number, z: number): number => {
    if (mapId === 'urban') {
      // Flat GTA-style city basin surrounded by dramatic skyline hills
      const edgeX = Math.abs(x) / (WORLD_SIZE * 0.5);
      const edgeZ = Math.abs(z) / (WORLD_SIZE * 0.5);
      const edge = Math.max(edgeX, edgeZ);
      const mtn = smoothstep(0.76, 0.99, edge);
      const ridge = Math.abs(fbm(x * 0.02 + 2.1, z * 0.02 - 1.3, 3));
      return 2.0 + mtn * mtn * (38 + ridge * 32);
    }

    if (mapId === 'desert') {
      // Sweeping golden dunes & sandstone mesas + flat highway corridor
      let h = fbm(x * 0.008 + 3.4, z * 0.008 - 5.2, 4) * 13.5;
      h += Math.sin(x * 0.028 + z * 0.016) * 2.2;
      const roadFlat = 1 - smoothstep(10, 26, Math.abs(x));
      h = h * (1 - roadFlat * 0.85) + 2.6 * (roadFlat * 0.85);
      // Base plateaus
      const dAlly = Math.hypot(x, z - 122);
      const af = 1 - smoothstep(32, 62, dAlly);
      h = h * (1 - af) + 2.6 * af;
      const dEnemy = Math.hypot(x, z + 125);
      const ef = 1 - smoothstep(36, 68, dEnemy);
      h = h * (1 - ef) + 3.2 * ef;
      // Outer rocky canyon rim
      const edge = Math.max(Math.abs(x) / (WORLD_SIZE * 0.5), Math.abs(z) / (WORLD_SIZE * 0.5));
      const mtn = smoothstep(0.68, 0.99, edge);
      h += mtn * mtn * (58 + Math.abs(fbm(x * 0.025, z * 0.025, 3)) * 42);
      return h + 2.4;
    }

    // Monsoon Valley & Midnight Outpost: rich valley + winding river + mountain ring
    let h = fbm(x * 0.0095, z * 0.0095, 4) * 9.5;
    h += fbm(x * 0.032, z * 0.032, 2) * 1.4;
    const centerDist = Math.hypot(x * 0.85, z * 0.72);
    const plainBlend = smoothstep(45, 195, centerDist);
    h = h * (0.28 + 0.72 * plainBlend) + 1.8;

    const dAlly = Math.hypot(x, z - 122);
    const allyFlat = 1 - smoothstep(32, 62, dAlly);
    h = h * (1 - allyFlat) + 2.6 * allyFlat;
    const dEnemy = Math.hypot(x, z + 125);
    const enemyFlat = 1 - smoothstep(36, 68, dEnemy);
    h = h * (1 - enemyFlat) + 3.0 * enemyFlat;

    // Flatten West Village & East Bazaar plateaus so houses/shops sit perfectly level
    const dVillage = Math.hypot(x + 118, z - 66);
    const vf = 1 - smoothstep(42, 74, dVillage);
    h = h * (1 - vf) + 2.6 * vf;
    const dBazaar = Math.hypot(x - 118, z + 64);
    const bf = 1 - smoothstep(42, 74, dBazaar);
    h = h * (1 - bf) + 2.6 * bf;

    const roadBlend = 1 - smoothstep(8, 22, Math.abs(x));
    const roadAlong = 1 - smoothstep(130, 165, Math.abs(z));
    h = h * (1 - roadBlend * roadAlong * 0.8) + 2.6 * (roadBlend * roadAlong * 0.8);

    const rz = riverCenterZ(x, mapId);
    const riverDist = Math.abs(z - rz);
    const riverMask = 1 - smoothstep(9.5, 22, riverDist);
    h = h * (1 - riverMask) + -4.6 * riverMask;

    const edge = Math.max(Math.abs(x) / (WORLD_SIZE * 0.5), Math.abs(z) / (WORLD_SIZE * 0.5));
    const mtn = smoothstep(0.68, 0.99, edge);
    const ridge = Math.abs(fbm(x * 0.022 + 5.1, z * 0.022 - 3.4, 4));
    h += mtn * mtn * (54 + ridge * 46);
    return h;
  };

  const getHeight = (x: number, z: number): number => {
    if (mapId !== 'urban' && mapId !== 'desert') {
      if (Math.abs(x) <= 9.5 && Math.abs(z) <= 28) return 2.85;
      const rzW = riverCenterZ(-126, mapId);
      if (Math.abs(x + 126) <= 7.5 && Math.abs(z - rzW) <= 26) return 2.65;
      const rzE = riverCenterZ(126, mapId);
      if (Math.abs(x - 126) <= 7.5 && Math.abs(z - rzE) <= 26) return 2.65;
    }
    return getRawTerrainHeight(x, z);
  };

  const getNormal = (x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 => {
    const eps = 1.1;
    const hL = getHeight(x - eps, z);
    const hR = getHeight(x + eps, z);
    const hD = getHeight(x, z - eps);
    const hU = getHeight(x, z + eps);
    return out.set(hL - hR, 2 * eps, hD - hU).normalize();
  };

  return { getHeight, getRawTerrainHeight, getNormal, isOnBridge };
}

function buildSkyDome(): { mat: THREE.ShaderMaterial; mesh: THREE.Mesh } {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x0f4fa8) },
      midColor: { value: new THREE.Color(0x5ea2e6) },
      horizonColor: { value: new THREE.Color(0xffe7c2) },
      bottomColor: { value: new THREE.Color(0x4a633b) },
      sunDir: { value: new THREE.Vector3(0.55, 0.42, 0.35).normalize() },
      sunColor: { value: new THREE.Color(0xfff1c4) },
      sunStrength: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunStrength;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, pow(max(h, 0.0), 0.72));
        col = mix(bottomColor, col, smoothstep(-0.18, 0.02, h));
        // Mie scattering atmospheric sun halo & bright solar disc
        float sDot = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sDot, 10.0) * 0.32 * sunStrength;
        col += sunColor * pow(sDot, 160.0) * 1.15 * sunStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(920, 32, 20), mat);
  return { mat, mesh };
}

export function createBattlefieldWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  mapId: BattlefieldId,
  initialEnv: EnvTime
): BattlefieldWorld {
  const group = new THREE.Group();
  scene.add(group);

  const { getHeight, getRawTerrainHeight, getNormal, isOnBridge } = createTerrainSamplers(mapId);

  const colliders: StaticCollider[] = [];
  const destructibles: DestructibleProp[] = [];
  const spotlights: THREE.Object3D[] = [];
  const nightLights: THREE.Light[] = [];
  const nightEmissives: THREE.MeshStandardMaterial[] = [];
  const lampBulbs: THREE.MeshBasicMaterial[] = [];
  const radarDishes: THREE.Object3D[] = [];
  const flagMeshes: THREE.Mesh[] = [];
  const turbineRotors: THREE.Object3D[] = [];
  const crossingGates: THREE.Object3D[] = [];
  const crossingBeacons: THREE.MeshBasicMaterial[] = [];
  const zipLines: ZipLineDef[] = [];
  const trafficLightSets: { red: THREE.MeshBasicMaterial; yellow: THREE.MeshBasicMaterial; green: THREE.MeshBasicMaterial }[] = [];
  const railwayZ = mapId === 'urban' ? 46 : 36;
  const trafficLightState: { phase: 'green' | 'yellow' | 'red'; timer: number; zPositions: number[] } = {
    phase: 'green',
    timer: 0,
    zPositions: mapId === 'urban' ? [-92, 0, 92] : [-92, 92],
  };
  let nextPropId = 1;

  // --- Lighting & Sky ---
  const { mat: skyMat, mesh: skyMesh } = buildSkyDome();
  group.add(skyMesh);

  const hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x61593f, 0.9);
  scene.add(hemiLight);
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff0d0, 1.95);
  sunLight.position.set(130, 165, 90);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 25;
  sunLight.shadow.camera.far = 520;
  const sc = 190;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(14, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false })
  );
  sunDisc.position.set(260, 210, 180);
  group.add(sunDisc);

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(10, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xdcecff, fog: false })
  );
  moonDisc.position.set(-220, 210, -180);
  group.add(moonDisc);

  // Night Starfield
  const starGeo = new THREE.BufferGeometry();
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.12 + Math.random() * 0.88);
    const r = 425;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xe6f2ff, size: 1.9, transparent: true, opacity: 0.92, fog: false })
  );
  group.add(stars);

  // Stylized clouds
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 1, metalness: 0, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(Math.random() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(7 + Math.random() * 7, 1), cloudMat);
      m.position.set((p - 1.5) * 9, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6);
      m.scale.set(1.45, 0.5, 1.0);
      cg.add(m);
    }
    cg.position.set((Math.random() - 0.5) * 440, 95 + Math.random() * 36, (Math.random() - 0.5) * 440);
    clouds.add(cg);
  }
  group.add(clouds);

  // --- Terrain Heightfield Mesh (96x96 smooth & fast!) ---
  const segs = 96;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = getRawTerrainHeight(x, z);
    posAttr.setY(i, h);

    if (mapId === 'urban') {
      const urbanBase = new THREE.Color(0x555b52);
      const park = new THREE.Color(0x4b6e35);
      const hillRock = new THREE.Color(0x66696e);
      cTmp.copy(urbanBase);
      if (Math.hypot(x, z) < 34) cTmp.lerp(park, 0.8);
      if (h > 6) cTmp.lerp(hillRock, smoothstep(6, 22, h));
    } else if (mapId === 'desert') {
      const sand = new THREE.Color(0xc9a367);
      const ochre = new THREE.Color(0xa67446);
      const mesa = new THREE.Color(0x7c5439);
      const n = fbm(x * 0.015, z * 0.015, 2) * 0.5 + 0.5;
      cTmp.copy(sand).lerp(ochre, n * 0.65);
      if (h > 14) cTmp.lerp(mesa, smoothstep(14, 34, h));
    } else {
      const desertNoise = fbm(x * 0.011 + 8.3, z * 0.011 - 2.1, 2);
      const desertFactor = smoothstep(-0.2, 0.55, desertNoise + (x / WORLD_SIZE) * 0.35 - (z / WORLD_SIZE) * 0.25);
      const grass = new THREE.Color(mapId === 'midnight' ? 0x3b5230 : 0x4f6d31);
      const dryGrass = new THREE.Color(0x7c7b40);
      const desert = new THREE.Color(0xb29562);
      const riverBed = new THREE.Color(0x5f5744);
      const rock = new THREE.Color(0x62605b);
      const snow = new THREE.Color(0xdce2e8);
      cTmp.copy(grass).lerp(dryGrass, 0.28 + desertFactor * 0.42);
      cTmp.lerp(desert, desertFactor * 0.68);
      if (h < WATER_LEVEL + 2.2) cTmp.lerp(riverBed, (1 - smoothstep(WATER_LEVEL - 0.5, WATER_LEVEL + 2.2, h)) * 0.85);
      if (h > 10) cTmp.lerp(rock, smoothstep(10, 26, h));
      if (h > 42) cTmp.lerp(snow, smoothstep(42, 62, h) * 0.82);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.terrainNoise,
      normalMap: textures.terrainNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.terrainRoughness,
      roughness: 0.94,
      metalness: 0.04,
    })
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- Water Surface (animated shimmering PBR river!) ---
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_SIZE * 0.96, 86, 40, 10).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x3b8fb8,
      map: textures.waterRipple,
      normalMap: textures.waterNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.12,
      metalness: 0.78,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 1.4,
    })
  );
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.visible = mapId === 'monsoon' || mapId === 'midnight';
  group.add(waterMesh);

  // --- Wooden River Pier / Dock next to the Patrol Speedboat ---
  if (mapId === 'monsoon' || mapId === 'midnight') {
    const pier = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4e31, roughness: 0.92 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 16), woodMat);
    deck.position.set(-28, WATER_LEVEL + 1.15, -14);
    deck.receiveShadow = true;
    pier.add(deck);
    for (const sx of [-1.9, 1.9]) {
      for (const sz of [-20, -14, -8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.8, 6), woodMat);
        post.position.set(-28 + sx, WATER_LEVEL + 0.35, sz);
        pier.add(post);
      }
    }
    group.add(pier);
  }

  // --- Cinematic Volumetric-Style Sun God-Ray Shafts (subtle zero-lag additive cones!) ---
  const godRays = new THREE.Group();
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c2,
    transparent: true,
    opacity: 0.055,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 4; i++) {
    const ray = new THREE.Mesh(new THREE.ConeGeometry(42 + i * 12, 290, 12, 1, true), rayMat);
    ray.position.set(140 + (i - 1.5) * 48, 120, 100 - i * 35);
    ray.rotation.set(-0.48, 0.2, 0.62);
    godRays.add(ray);
  }
  group.add(godRays);

  // --- Floating Golden Ambient Dust / Pollen Motes (instant AAA depth!) ---
  const moteCount = 260;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 320;
    motePos[i * 3 + 1] = 3 + Math.random() * 28;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 320;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0xffe9b5, size: 0.62, transparent: true, opacity: 0.45, depthWrite: false })
  );
  group.add(motes);

  // --- Shared PBR Building Materials (Normal + Roughness + Metalness) ---
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.88,
    metalness: 0.1,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.82, envMapIntensity: 1.3 });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0xa4926e, roughness: 0.96, metalness: 0.02 });
  const hangarMat = new THREE.MeshStandardMaterial({
    map: textures.metalPanel,
    normalMap: textures.metalNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.metalRoughness,
    roughness: 0.45,
    metalness: 0.68,
    envMapIntensity: 1.2,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: textures.sidewalk, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 });
  const crosswalkMat = new THREE.MeshStandardMaterial({ map: textures.crosswalk, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road,
    normalMap: textures.roadNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures.roadRoughness,
    roughness: 0.78,
    metalness: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const facadeMat = new THREE.MeshStandardMaterial({
    map: textures.buildingFacade,
    normalMap: textures.concreteNormal,
    roughness: 0.44,
    metalness: 0.38,
    emissive: new THREE.Color(0xffb85c),
    emissiveMap: textures.buildingFacade,
    emissiveIntensity: 0.14,
  });
  nightEmissives.push(facadeMat);

  const bunkerGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffc864,
    emissive: 0xff9d2e,
    emissiveIntensity: 0.3,
    roughness: 0.4,
  });
  nightEmissives.push(bunkerGlowMat);

  const registerBoxCollider = (x: number, z: number, w: number, d: number, h: number, baseY: number) => {
    colliders.push({ x, z, halfW: w * 0.5, halfD: d * 0.5, height: h, baseY });
  };

  const dirtRoadMat = new THREE.MeshStandardMaterial({
    map: textures.dirtPath,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const addDirtPath = (x1: number, z1: number, x2: number, z2: number, width = 7.5) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const segCount = Math.max(4, Math.ceil(len / 8));
    const g = new THREE.PlaneGeometry(width, len, 1, segCount);
    g.rotateX(-Math.PI / 2);
    const angle = Math.atan2(dx, dz);
    const pa = g.attributes.position as THREE.BufferAttribute;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    for (let i = 0; i < pa.count; i++) {
      const lx = pa.getX(i);
      const lz = pa.getZ(i);
      const wx = cx + lx * Math.cos(angle) + lz * Math.sin(angle);
      const wz = cz - lx * Math.sin(angle) + lz * Math.cos(angle);
      pa.setXYZ(i, wx, getHeight(wx, wz) + 0.12, wz);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, dirtRoadMat);
    m.receiveShadow = true;
    group.add(m);
  };

  // --- Shared Cached Materials for Houses & Shops (huge FPS boost!) ---
  const HOUSE_COLORS = [0xf2dfc0, 0xdfe9f2, 0xf2d1c9, 0xd8e6d3, 0xe8d9be, 0xf5ece0];
  const cachedWallMats = HOUSE_COLORS.map(
    (color) => new THREE.MeshStandardMaterial({ map: textures.villageWall, color, roughness: 0.9 })
  );
  const sharedDoorMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
  const sharedTankMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.12 });
  const sharedTerraRoofMat = new THREE.MeshStandardMaterial({ color: 0xa64b33, roughness: 0.85, flatShading: true });
  const sharedAwningMat = new THREE.MeshStandardMaterial({ map: textures.awningStripe, roughness: 0.9 });
  const sharedCrateMat = new THREE.MeshStandardMaterial({ map: textures.crateWood, roughness: 0.85 });
  const cachedSignMats = textures.shopSigns.map((signTex) => {
    const m = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.35 });
    nightEmissives.push(m);
    return m;
  });

  // --- South-Asian Village House Builder (shared materials, super fast!) ---
  const addVillageHouse = (x: number, z: number, rotY: number, seed: number, floors = 1) => {
    const y = getHeight(x, z);
    const hg = new THREE.Group();
    hg.position.set(x, y, z);
    hg.rotation.y = rotY;
    const w = 8.4 + (seed % 3) * 1.4;
    const d = 7.2 + ((seed + 1) % 2) * 1.2;
    const h = floors === 2 ? 7.4 : 4.2;

    const wallMat = cachedWallMats[seed % cachedWallMats.length];
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    hg.add(body);

    if (floors === 2 && seed % 2 === 0) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3.2, 4), sharedTerraRoofMat);
      roof.position.y = h + 1.6;
      roof.rotation.y = Math.PI / 4;
      hg.add(roof);
    } else {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.4, d + 0.6), concreteMat);
      slab.position.y = h + 0.2;
      hg.add(slab);
      for (const sz of [-d * 0.5, d * 0.5]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.9, 0.35), wallMat);
        p.position.set(0, h + 0.75, sz);
        hg.add(p);
      }
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.35, 8), sharedTankMat);
      tank.position.set(w * 0.22, h + 1.0, -d * 0.18);
      hg.add(tank);
    }

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.16), sharedDoorMat);
    door.position.set(-w * 0.15, 1.15, d * 0.5 + 0.04);
    hg.add(door);

    for (const wx of [-w * 0.34, w * 0.24]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 0.18), bunkerGlowMat);
      win.position.set(wx, 2.3, d * 0.5 + 0.04);
      hg.add(win);
      if (floors === 2) {
        const w2 = win.clone();
        w2.position.y = 5.4;
        hg.add(w2);
      }
    }

    group.add(hg);
    registerBoxCollider(x, z, w, d, h + 0.5, y);
  };

  // --- Village / Bazaar Shop (shared materials, zero lag even with 14+ shops!) ---
  const addShop = (x: number, z: number, rotY: number, signIndex: number) => {
    const y = getHeight(x, z);
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = rotY;
    const w = 9.0, d = 6.8, h = 4.6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cachedWallMats[(signIndex + 2) % cachedWallMats.length]);
    body.position.y = h * 0.5;
    body.receiveShadow = true;
    sg.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.4, d + 0.5), concreteMat);
    roof.position.y = h + 0.2;
    sg.add(roof);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 1.25, 0.22), cachedSignMats[signIndex % cachedSignMats.length]);
    sign.position.set(0, 3.85, d * 0.5 + 0.14);
    sg.add(sign);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.12, 2.2), sharedAwningMat);
    awning.position.set(0, 2.95, d * 0.5 + 1.0);
    awning.rotation.x = 0.28;
    sg.add(awning);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 1.9, 0.18), bunkerGlowMat);
    counter.position.set(0, 1.3, d * 0.5 + 0.05);
    sg.add(counter);

    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), sharedCrateMat);
    crate.position.set(-w * 0.32, 0.45, d * 0.5 + 1.1);
    sg.add(crate);

    group.add(sg);
    registerBoxCollider(x, z, w, d, h + 0.5, y);
  };

  // --- Overhead Bazaar String Lights / Bunting ---
  const addStringLights = (x1: number, z1: number, x2: number, z2: number, height = 6.8) => {
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const sag = Math.sin(t * Math.PI) * 0.9;
      const y = getHeight(x, z) + height - sag;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 6, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd166 : 0xff7b21 })
      );
      bulb.position.set(x, y, z);
      group.add(bulb);
    }
  };

  // --- Tall Village Water Tower Landmark ---
  const buildWaterTower = (x: number, z: number) => {
    const y = getHeight(x, z);
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 16, 6), concreteMat);
        leg.position.set(sx, 8, sz);
        leg.castShadow = true;
        wg.add(leg);
      }
    }
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.2, 5.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2ddd2, roughness: 0.72 })
    );
    tank.position.y = 18.2;
    tank.castShadow = true;
    wg.add(tank);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(4.46, 4.46, 0.9, 14),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
    );
    stripe.position.y = 18.2;
    wg.add(stripe);
    group.add(wg);
    registerBoxCollider(x, z, 5.5, 5.5, 21, y);
  };

  // --- Fuel Station Canopy ---
  const buildFuelStation = (x: number, z: number) => {
    const y = getHeight(x, z);
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42 })
    );
    canopy.position.y = 6.2;
    canopy.castShadow = true;
    fg.add(canopy);
    for (const sx of [-6, 6]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6.2, 0.8), concreteMat);
      col.position.set(sx, 3.1, 0);
      col.castShadow = true;
      fg.add(col);
    }
    for (const px of [-3, 0, 3]) {
      const pump = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 2.2, 0.8),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
      );
      pump.position.set(px, 1.1, 0);
      fg.add(pump);
    }
    group.add(fg);
  };

  // --- East-West Railway Track + Level Crossing (Phatak!) ---
  const buildRailwayLine = (rz: number) => {
    const railGroup = new THREE.Group();
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x5c574f, roughness: 0.98 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.94 });

    // Gravel embankment bed across the map
    const bed = new THREE.Mesh(new THREE.BoxGeometry(740, 0.35, 6.2), ballastMat);
    bed.position.set(0, 2.75, rz);
    bed.receiveShadow = true;
    railGroup.add(bed);

    // Twin steel rails
    for (const rOff of [-1.2, 1.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(740, 0.24, 0.22), railMat);
      rail.position.set(0, 3.05, rz + rOff);
      railGroup.add(rail);
    }

    // Wooden sleepers / ties (instanced for silky performance!)
    const tieCount = 240;
    const tieInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.16, 3.6), tieMat, tieCount);
    const dObj = new THREE.Object3D();
    for (let i = 0; i < tieCount; i++) {
      dObj.position.set(-360 + i * 3.0, 2.94, rz);
      dObj.updateMatrix();
      tieInst.setMatrixAt(i, dObj.matrix);
    }
    railGroup.add(tieInst);

    // Level Crossing Gate Arms + Flashing Red Warning Beacons at Main Highway (x = 0)
    const gateMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    for (const sideZ of [-1, 1]) {
      const postX = sideZ < 0 ? -9.5 : 9.5;
      const postZ = rz + sideZ * 5.2;
      const gy = getHeight(postX, postZ);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.2, 8), steelMat);
      post.position.set(postX, gy + 1.6, postZ);
      railGroup.add(post);

      // Warning red beacon bulb
      const bMat = new THREE.MeshBasicMaterial({ color: 0x331111 });
      crossingBeacons.push(bMat);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), bMat);
      beacon.position.set(postX, gy + 3.4, postZ);
      railGroup.add(beacon);

      // Animated pivoting barrier arm
      const pivot = new THREE.Group();
      pivot.position.set(postX, gy + 1.9, postZ);
      const armDir = sideZ < 0 ? 1 : -1;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.24, 0.24), gateMat);
      arm.position.set(armDir * 8.2, 0, 0);
      pivot.add(arm);
      for (let k = 2; k <= 14; k += 4) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 0.28), stripeMat);
        st.position.set(armDir * k, 0, 0);
        pivot.add(st);
      }
      railGroup.add(pivot);
      crossingGates.push(pivot);
    }

    group.add(railGroup);
  };

  // --- Highway / Intersection Traffic Light Signals (Red / Yellow / Green!) ---
  const buildTrafficLight = (x: number, z: number, rotY = 0) => {
    const y = getHeight(x, z);
    const tg = new THREE.Group();
    tg.position.set(x, y, z);
    tg.rotation.y = rotY;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), steelMat);
    pole.position.y = 3.1; tg.add(pole);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.95, 0.56), new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.7 }));
    housing.position.set(0, 5.5, 0.35); tg.add(housing);

    const red = new THREE.MeshBasicMaterial({ color: 0x331111 });
    const yellow = new THREE.MeshBasicMaterial({ color: 0x332b11 });
    const green = new THREE.MeshBasicMaterial({ color: 0x22ff55 });
    const rBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), red); rBulb.position.set(0, 6.1, 0.62); tg.add(rBulb);
    const yBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), yellow); yBulb.position.set(0, 5.5, 0.62); tg.add(yBulb);
    const gBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), green); gBulb.position.set(0, 4.9, 0.62); tg.add(gBulb);

    trafficLightSets.push({ red, yellow, green });
    group.add(tg);
  };

  // --- Tall Spinning Wind Turbine (like reference screenshot 1!) ---
  const buildWindTurbine = (x: number, z: number, rotY = 0.2) => {
    const y = getHeight(x, z);
    const tg = new THREE.Group();
    tg.position.set(x, y, z);
    tg.rotation.y = rotY;
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.25 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.75, 42, 10), whiteMat);
    tower.position.y = 21; tower.castShadow = true; tg.add(tower);
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 5.6), whiteMat);
    nacelle.position.set(0, 42.5, 0.8); tg.add(nacelle);
    const rotor = new THREE.Group();
    rotor.position.set(0, 42.5, -2.4);
    const hub = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.6, 8), whiteMat);
    hub.rotation.x = -Math.PI / 2; rotor.add(hub);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const bWrap = new THREE.Group();
      bWrap.rotation.z = a;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 22, 0.24), whiteMat);
      blade.position.y = 11.2; blade.castShadow = true; bWrap.add(blade);
      rotor.add(bWrap);
    }
    tg.add(rotor);
    turbineRotors.push(rotor);
    group.add(tg);
    registerBoxCollider(x, z, 3.6, 3.6, 42, y);
  };

  // --- Rusty Cylindrical Fuel Tank + Chain-Link Fence (like reference screenshot 3!) ---
  const buildFuelTank = (x: number, z: number, rotY = 0) => {
    const y = getHeight(x, z);
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x7c4430, roughness: 0.78, metalness: 0.42 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 10.5, 14), rustMat);
    tank.rotation.z = Math.PI / 2;
    tank.position.y = 3.2;
    tank.castShadow = true;
    tank.receiveShadow = true;
    fg.add(tank);
    // Concrete saddle legs
    for (const sx of [-3.2, 3.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 4.4), concreteMat);
      leg.position.set(sx, 1.1, 0);
      fg.add(leg);
    }
    // Simple steel fence frame around tank
    const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.6, 5);
    for (const px of [-6.4, 0, 6.4]) {
      for (const pz of [-4.2, 4.2]) {
        const post = new THREE.Mesh(postGeo, steelMat);
        post.position.set(px, 1.8, pz);
        fg.add(post);
      }
    }
    group.add(fg);
    registerBoxCollider(x, z, 11.2, 6.2, 6.0, y);
  };

  // --- Realistic Highway Road Strip Builder ---
  const addRoadStrip = (x1: number, z1: number, x2: number, z2: number, width: number, withSidewalk = false) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const segCount = Math.max(4, Math.ceil(len / 8));
    const g = new THREE.PlaneGeometry(width, len, 1, segCount);
    g.rotateX(-Math.PI / 2);
    const angle = Math.atan2(dx, dz);
    const pa = g.attributes.position as THREE.BufferAttribute;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    for (let i = 0; i < pa.count; i++) {
      const lx = pa.getX(i);
      const lz = pa.getZ(i);
      const wx = cx + lx * Math.cos(angle) + lz * Math.sin(angle);
      const wz = cz - lx * Math.sin(angle) + lz * Math.cos(angle);
      pa.setXYZ(i, wx, getHeight(wx, wz) + 0.14, wz);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, roadMat);
    m.receiveShadow = true;
    group.add(m);

    if (withSidewalk) {
      const sg = new THREE.PlaneGeometry(width + 6.5, len, 1, Math.max(2, Math.ceil(len / 18)));
      sg.rotateX(-Math.PI / 2);
      const spa = sg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < spa.count; i++) {
        const lx = spa.getX(i);
        const lz = spa.getZ(i);
        const wx = cx + lx * Math.cos(angle) + lz * Math.sin(angle);
        const wz = cz - lx * Math.sin(angle) + lz * Math.cos(angle);
        spa.setXYZ(i, wx, getHeight(wx, wz) + 0.08, wz);
      }
      sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, sidewalkMat);
      sm.receiveShadow = true;
      group.add(sm);
    }
  };

  // Street Lamp with glowing night pool
  const addStreetLamp = (x: number, z: number, sideSign = 1) => {
    const y = getHeight(x, z);
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 6), steelMat);
    pole.position.y = 3.8;
    pole.castShadow = true;
    lg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.16), steelMat);
    arm.position.set(sideSign * 1.0, 7.5, 0);
    lg.add(arm);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
    lampBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.45), bulbMat);
    bulb.position.set(sideSign * 1.8, 7.36, 0);
    lg.add(bulb);

    group.add(lg);
    // Soft zero-cost glowing light pool sprite on the ground instead of expensive PointLight!
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 12),
      new THREE.MeshBasicMaterial({ color: 0xffcb78, transparent: true, opacity: 0.12, depthWrite: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + sideSign * 1.8, y + 0.16, z);
    group.add(pool);
  };

  // Concrete Jersey Barrier along roads / checkpoints
  const addBarrier = (x: number, z: number, rotY = 0) => {
    const y = getHeight(x, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 0.8), concreteMat);
    mesh.position.set(x, y + 0.55, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    registerBoxCollider(x, z, rotY === 0 ? 3.8 : 1.0, rotY === 0 ? 1.0 : 3.8, 1.2, y);
  };

  // Shipping container prop
  const addContainer = (x: number, z: number, rotY: number, color: number) => {
    const y = getHeight(x, z);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 3.0, 7.2),
      new THREE.MeshStandardMaterial({ map: textures.metalPanel, color, roughness: 0.55, metalness: 0.45 })
    );
    m.position.set(x, y + 1.5, z);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    registerBoxCollider(x, z, 3.4, 7.2, 3.1, y);
  };

  // Architectural Modern Skyscraper (Podium lobby, stepped setback tower, reflective glass, spire & beacon)
  const addCityBuilding = (x: number, z: number, w: number, d: number, h: number) => {
    const y = getHeight(x, z);
    const bg = new THREE.Group();
    bg.position.set(x, y, z);

    // Ground-floor podium lobby with dark reflective storefront glass band
    const podH = Math.min(4.8, h * 0.25);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, podH, d + 0.8), concreteMat);
    podium.position.y = podH * 0.5;
    podium.castShadow = true;
    podium.receiveShadow = true;
    bg.add(podium);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.4, d + 1.8), steelMat);
    canopy.position.y = podH + 0.1;
    bg.add(canopy);

    // Main curtain-wall tower shaft
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    bg.add(body);

    // Corner architectural steel mullions for realistic depth
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.55), steelMat);
        col.position.set(sx * (w * 0.5), h * 0.5, sz * (d * 0.5));
        bg.add(col);
      }
    }

    // Stepped upper setback crown for tall towers
    let topY = h;
    if (h >= 24) {
      const tierH = h * 0.24;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, tierH, d * 0.72), facadeMat);
      tier.position.y = h + tierH * 0.5;
      tier.castShadow = true;
      bg.add(tier);
      topY = h + tierH;

      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.75, d * 0.76), concreteMat);
      crown.position.y = topY + 0.35;
      bg.add(crown);

      // Communication spire + blinking red aviation beacon (blooms cleanly!)
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 8.5, 8), steelMat);
      spire.position.set(0, topY + 4.8, 0);
      bg.add(spire);
      const avBeacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1111, emissiveIntensity: 3.4 })
      );
      avBeacon.position.set(0, topY + 9.2, 0);
      bg.add(avBeacon);
    } else {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.75, d + 0.5), concreteMat);
      roof.position.y = h + 0.35;
      roof.castShadow = true;
      bg.add(roof);
    }

    // Rooftop HVAC penthouse units
    const ac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 1.9, d * 0.28), steelMat);
    ac.position.set(w * 0.14, topY + 1.3, -d * 0.12);
    bg.add(ac);

    // Emissive Neon LED Architectural Strip / Billboard (glows via UnrealBloomPass!)
    const neonColors = [0x38bdf8, 0xf43f5e, 0xfacc15, 0xa855f7, 0x34d399];
    const nc = neonColors[Math.abs(Math.round(x + z)) % neonColors.length];
    const bbMat = new THREE.MeshStandardMaterial({ color: nc, emissive: nc, emissiveIntensity: 2.2, roughness: 0.2 });
    const bb = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 3.4, 0.32), bbMat);
    bb.position.set(0, h * 0.58, d * 0.5 + 0.2);
    bg.add(bb);

    // Glowing roof trim strip
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.28, d + 0.2), bbMat);
    trimBar.position.y = h - 0.5;
    bg.add(trimBar);

    group.add(bg);
    registerBoxCollider(x, z, w, d, h + 1, y);
  };

  // Bridge builder (Valley & Midnight)
  const buildBridge = (cx: number, cz: number, width: number, length: number, deckY: number) => {
    const bg = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.9, length), concreteMat);
    deck.position.set(cx, deckY - 0.45, cz);
    deck.receiveShadow = true;
    deck.castShadow = true;
    bg.add(deck);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, length), steelMat);
      rail.position.set(cx + side * (width * 0.5 - 0.38), deckY + 0.6, cz);
      rail.castShadow = true;
      bg.add(rail);
      for (let zOff = -length * 0.4; zOff <= length * 0.41; zOff += length * 0.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.78, 4.6, 0.78), steelMat);
        post.position.set(cx + side * (width * 0.5 - 0.42), deckY + 2.2, cz + zOff);
        post.castShadow = true;
        bg.add(post);
      }
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, length * 0.84), steelMat);
      topBeam.position.set(cx + side * (width * 0.5 - 0.42), deckY + 4.4, cz);
      bg.add(topBeam);
    }
    for (const zOff of [-length * 0.28, 0, length * 0.28]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 7.2, 2.6), concreteMat);
      pier.position.set(cx, deckY - 4.0, cz + zOff);
      bg.add(pier);
    }
    group.add(bg);
  };

  // --- Shared Military Structure Helpers ---
  const buildBunker = (x: number, z: number, rotY = 0, glowColor = 0xff9d2e) => {
    const y = getHeight(x, z);
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.BoxGeometry(11, 3.6, 8), concreteMat);
    base.position.y = 1.8;
    base.castShadow = true;
    base.receiveShadow = true;
    b.add(base);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 9.2), concreteMat);
    roof.position.y = 3.9;
    roof.castShadow = true;
    b.add(roof);
    const gm = bunkerGlowMat.clone();
    gm.emissive.setHex(glowColor);
    nightEmissives.push(gm);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 0.4), gm);
    slit.position.set(0, 2.45, 3.9);
    b.add(slit);
    for (let i = -3; i <= 3; i++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.0), sandbagMat);
      bag.position.set(i * 1.45, 0.42, 5.2);
      bag.castShadow = true;
      b.add(bag);
    }
    group.add(b);
    registerBoxCollider(x, z, 11.2, 8.2, 4.4, y);
  };

  const buildWatchtower = (x: number, z: number, isEnemy: boolean) => {
    const y = getHeight(x, z);
    const t = new THREE.Group();
    t.position.set(x, y, z);
    for (const sx of [-1.7, 1.7]) {
      for (const sz of [-1.7, 1.7]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 11, 0.45), steelMat);
        leg.position.set(sx, 5.5, sz);
        leg.castShadow = true;
        t.add(leg);
      }
    }
    for (const h of [3.5, 7.2]) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 3.8), steelMat);
      b1.position.y = h;
      t.add(b1);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 5.6), concreteMat);
    deck.position.y = 11.2;
    deck.castShadow = true;
    t.add(deck);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.4, 5.2), steelMat);
    wall.position.y = 12.1;
    t.add(wall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.4, 6.0), concreteMat);
    roof.position.y = 14.5;
    roof.castShadow = true;
    t.add(roof);

    const pivot = new THREE.Group();
    pivot.position.y = 13.7;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.5, 0.9, 8),
      new THREE.MeshBasicMaterial({ color: isEnemy ? 0xffaa88 : 0xfff1c4 })
    );
    lamp.rotation.x = Math.PI / 2;
    pivot.add(lamp);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(7.5, 30, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: isEnemy ? 0xff9b71 : 0xfff2c2,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    cone.rotation.x = -Math.PI * 0.36;
    cone.position.set(0, -6.5, 13.5);
    pivot.add(cone);
    t.add(pivot);
    spotlights.push(pivot);

    const pl = null; // Zero-cost spotlight cone handles night glow smoothly!
    void pl;
    group.add(t);
    registerBoxCollider(x, z, 4.4, 4.4, 14.8, y);
  };

  const buildHangar = (x: number, z: number, rotY = 0) => {
    const y = getHeight(x, z);
    const h = new THREE.Group();
    h.position.set(x, y, z);
    h.rotation.y = rotY;
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 20, 12, 1, false, 0, Math.PI), hangarMat);
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 0.2;
    arch.castShadow = true;
    arch.receiveShadow = true;
    h.add(arch);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.4, 20.5), concreteMat);
    floor.position.y = 0.2;
    floor.receiveShadow = true;
    h.add(floor);
    group.add(h);
    registerBoxCollider(x, z, 17, 20, 8.5, y);
  };

  const buildRuinedBuilding = (x: number, z: number, rotY: number) => {
    const y = getHeight(x, z);
    const r = new THREE.Group();
    r.position.set(x, y, z);
    r.rotation.y = rotY;
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(10, 6.2, 1.1), concreteMat);
    w1.position.set(0, 3.1, -4.4);
    w1.castShadow = true;
    r.add(w1);
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.6, 8.8), concreteMat);
    w2.position.set(-4.4, 2.3, 0);
    w2.castShadow = true;
    r.add(w2);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 5.2), concreteMat);
    slab.position.set(-1.1, 2.0, -1.4);
    slab.rotation.set(0.18, 0.08, -0.24);
    r.add(slab);
    group.add(r);
    registerBoxCollider(x, z, 9.2, 8.8, 5.8, y);
  };

  const buildFlag = (x: number, z: number, tex: THREE.CanvasTexture, poleHeight = 16) => {
    const y = getHeight(x, z);
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, poleHeight, 8), steelMat);
    pole.position.y = poleHeight * 0.5;
    pole.castShadow = true;
    fg.add(pole);
    // Gold finial sphere at top
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 })
    );
    finial.position.y = poleHeight + 0.15;
    fg.add(finial);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 4.4, 8, 1),
      new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.65 })
    );
    banner.position.set(3.6, poleHeight - 2.3, 0);
    fg.add(banner);
    flagMeshes.push(banner);
    group.add(fg);
  };

  const addBarrel = (x: number, z: number) => {
    const y = getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.55, 10), new THREE.MeshStandardMaterial({ color: 0xc9352b, roughness: 0.45, metalness: 0.35 }));
    drum.position.y = 0.78;
    drum.castShadow = true;
    g.add(drum);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.26, 10), new THREE.MeshStandardMaterial({ color: 0xf4c430 }));
    stripe.position.y = 0.85;
    g.add(stripe);
    group.add(g);
    destructibles.push({ id: nextPropId++, kind: 'barrel', mesh: g, x, y, z, radius: 1.2, hp: 25, maxHp: 25, destroyed: false, explosive: true });
  };

  const addSupplyCrate = (x: number, z: number) => {
    const y = getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 1.9), new THREE.MeshStandardMaterial({ map: textures.crateWood, roughness: 0.85 }));
    box.position.y = 0.72;
    box.castShadow = true;
    g.add(box);
    group.add(g);
    destructibles.push({ id: nextPropId++, kind: 'crate', mesh: g, x, y, z, radius: 1.4, hp: 22, maxHp: 22, destroyed: false });
  };

  const addRadarTower = (x: number, z: number, isObjective = true) => {
    const y = getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 3.4), concreteMat);
    ped.position.y = 2.6;
    ped.castShadow = true;
    g.add(ped);
    const dishPivot = new THREE.Group();
    dishPivot.position.y = 6.2;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.7, 1.1, 14), new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.5, metalness: 0.4 }));
    dish.rotation.x = Math.PI * 0.38;
    dish.castShadow = true;
    dishPivot.add(dish);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    beacon.position.y = 1.9;
    dishPivot.add(beacon);
    g.add(dishPivot);
    radarDishes.push(dishPivot);
    group.add(g);
    destructibles.push({ id: nextPropId++, kind: 'radar', mesh: g, x, y, z, radius: 3.1, hp: 110, maxHp: 110, destroyed: false, isObjective, explosive: true });
  };

  // --- MAP-SPECIFIC LAYOUTS ---
  if (mapId === 'urban') {
    // GTA-Style City Grid with realistic multi-lane streets, sidewalks, crosswalks, street lamps & high-rises!
    const avenues = [-92, 0, 92];
    avenues.forEach((pos) => {
      addRoadStrip(pos, 165, pos, -165, 16, true);
      addRoadStrip(-165, pos, 165, pos, 16, true);
    });

    // Zebra crosswalks around central intersection
    for (const [cx, cz, ry] of [
      [0, 12, 0], [0, -12, 0], [12, 0, Math.PI / 2], [-12, 0, Math.PI / 2],
      [0, 104, 0], [0, -104, 0],
    ]) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(14, 5.2), crosswalkMat);
      cw.rotation.x = -Math.PI / 2;
      cw.rotation.z = ry;
      cw.position.set(cx, getHeight(cx, cz) + 0.16, cz);
      group.add(cw);
    }

    // Street lamps lining main avenue
    for (let z = -140; z <= 140; z += 36) {
      if (Math.abs(z) < 16 || Math.abs(Math.abs(z) - 92) < 16) continue;
      addStreetLamp(-10.8, z, 1);
      addStreetLamp(10.8, z, -1);
    }

    // Multi-story skyscrapers & commercial blocks (keeping wide roads completely clear!)
    const blocks: [number, number, number, number, number][] = [
      [-46, -46, 28, 26, 24], [46, -46, 30, 24, 32],
      [-46, 46, 26, 28, 20], [46, 46, 28, 28, 28],
      [-136, -46, 26, 28, 22], [136, -46, 28, 26, 30],
      [-136, 46, 26, 26, 18], [136, 46, 26, 28, 26],
      [-46, -136, 28, 22, 24], [46, -136, 28, 22, 34],
      [-46, 136, 28, 22, 19], [46, 136, 28, 22, 22],
    ];
    blocks.forEach(([x, z, w, d, h]) => addCityBuilding(x, z, w, d, h));

    // Tactical roadblocks & shipping containers
    addBarrier(-18, 24, 0.2);
    addBarrier(18, -24, -0.2);
    addContainer(-22, -62, 0, 0x3b6e8c);
    addContainer(22, 62, 0, 0x8f4c36);
    addContainer(-64, 18, Math.PI / 2, 0x4f6d3a);
  } else {
    // Highways & Multi-Route Network across BIG 840m Map!
    addRoadStrip(0, 220, 0, -220, 14, mapId === 'midnight');
    addRoadStrip(-185, 92, 185, 92, 10);
    addRoadStrip(-185, -92, 185, -92, 10);
    addRoadStrip(-185, 190, 185, 190, 9.5);
    addRoadStrip(-185, -190, 185, -190, 9.5);

    // West Village Dirt Route & East Bazaar Bypass Route
    addDirtPath(-126, 190, -126, -190, 8.5);
    addDirtPath(126, 190, 126, -190, 8.5);
    // Flanking alley / gully dirt trails linking village & main highway
    addDirtPath(-126, 66, 0, 66, 5.2);
    addDirtPath(0, -64, 126, -64, 5.2);

    // Street lamps along main military highway
    for (let z = -198; z <= 198; z += 44) {
      if (mapId !== 'desert' && Math.abs(z) < 28) continue;
      addStreetLamp(-9.2, z, 1);
      addStreetLamp(9.2, z, -1);
    }

    if (mapId === 'monsoon' || mapId === 'midnight') {
      buildBridge(0, 0, 18, 56, 2.85);
      buildBridge(-126, riverCenterZ(-126, mapId), 14, 52, 2.65);
      buildBridge(126, riverCenterZ(126, mapId), 14, 52, 2.65);
    } else {
      addBarrier(-11, 36, 0.1);
      addBarrier(11, -36, -0.1);
      addContainer(-24, 10, 0.1, 0x8c5b3e);
      addContainer(26, -12, -0.2, 0x5c6970);
      addContainer(-36, -54, 0, 0x9b7e48);
    }

    // --- Populate WEST VILLAGE (Homes + Narrow Gullies + Water Tower) ---
    addVillageHouse(-106, 54, Math.PI / 2, 0, 2);
    addVillageHouse(-106, 74, Math.PI / 2, 1, 1); // narrow gully between houses!
    addVillageHouse(-106, 94, Math.PI / 2, 2, 2);
    addVillageHouse(-146, 52, -Math.PI / 2, 3, 1);
    addVillageHouse(-146, 72, -Math.PI / 2, 4, 2);
    addVillageHouse(-146, 92, -Math.PI / 2, 5, 1);
    addVillageHouse(-84, 52, 0, 2, 1);
    addVillageHouse(-84, 78, Math.PI, 0, 2);
    buildWaterTower(-164, 68);
    addStringLights(-114, 62, -138, 62);
    addStringLights(-114, 82, -138, 82);

    // --- Populate EAST BAZAAR & MARKET (14 bustling shops on BOTH sides + village chai stalls!) ---
    for (let i = 0; i < 6; i++) {
      const sz = -102 + i * 13.5;
      addShop(108, sz, -Math.PI / 2, i);
      addShop(144, sz, Math.PI / 2, (i + 3) % 6);
    }
    // 2 Local village chai & general stores right inside West Village
    addShop(-106, 36, Math.PI / 2, 0);
    addShop(-146, 36, -Math.PI / 2, 1);

    addStringLights(115, -56, 137, -56);
    addStringLights(115, -72, 137, -72);
    addStringLights(115, -88, 137, -88);
    buildFuelStation(42, 44);

    // Reference-inspired landmarks: Giant spinning wind turbines on hills + rusty fuel tanks
    buildWindTurbine(94, 152, -0.35);
    buildWindTurbine(156, 118, -0.5);
    buildWindTurbine(-178, -96, 0.45);
    buildFuelTank(-74, 62, 0.2);
    buildFuelTank(68, -48, -0.15);
  }

  // --- Shared Allied FOB & Hostile Outpost ---
  // Dedicated Spawn-Side HELIPAD (close & unmistakably marked for entering Helicopter with [G]!)
  const makeHelipad = (hx: number, hz: number) => {
    const hy = getHeight(hx, hz);
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ map: textures.helipad, roughness: 0.85 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(hx, hy + 0.16, hz);
    pad.receiveShadow = true;
    group.add(pad);
    // Glowing corner beacons around helipad
    for (const sx of [-11, 11]) {
      for (const sz of [-11, 11]) {
        const b = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        b.position.set(hx + sx, hy + 0.55, hz + sz);
        group.add(b);
      }
    }
  };
  makeHelipad(28, 86);
  makeHelipad(28, 122);

  // Dedicated Spawn-Side TANK BAY / GARAGE PAD (easy to spot & drive out Tank with [G]!)
  const makeTankBay = (tx: number, tz: number) => {
    const ty = getHeight(tx, tz);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.35, 22),
      concreteMat
    );
    slab.position.set(tx, ty + 0.12, tz);
    slab.receiveShadow = true;
    group.add(slab);
    // Yellow hazard trim stripes along edges
    const hazMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const sx of [-9.4, 9.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 21), hazMat);
      strip.position.set(tx + sx, ty + 0.16, tz);
      group.add(strip);
    }
    // Steel overhead bay canopy frame (open front & back so tank drives straight out!)
    for (const sx of [-8.8, 8.8]) {
      for (const sz of [-8.5, 8.5]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.4, 0.65), steelMat);
        col.position.set(tx + sx, ty + 3.2, tz + sz);
        group.add(col);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.55, 18.6), hangarMat);
    roof.position.set(tx, ty + 6.5, tz);
    roof.receiveShadow = true;
    group.add(roof);
    // Glowing amber bay entrance beacon
    for (const sx of [-8.8, 8.8]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      lamp.position.set(tx + sx, ty + 6.2, tz - 9.2);
      group.add(lamp);
    }
  };
  makeTankBay(-26, 86);

  // --- Detailed Allied Military Base Camp ("TRIDENT CAMP") right behind spawn! ---
  const buildBaseCamp = () => {
    const tentMat = new THREE.MeshStandardMaterial({ color: 0x556442, roughness: 0.94 });
    const tentTrim = new THREE.MeshStandardMaterial({ color: 0x3b452d, roughness: 0.92 });
    const addArmyTent = (tx: number, tz: number, rotY = 0) => {
      const ty = getHeight(tx, tz);
      const tg = new THREE.Group();
      tg.position.set(tx, ty, tz);
      tg.rotation.y = rotY;
      // Arched canvas body
      const body = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 8.2, 8, 1, false, 0, Math.PI), tentMat);
      body.rotation.z = Math.PI / 2;
      body.rotation.y = Math.PI / 2;
      body.position.y = 0.2;
      body.castShadow = true;
      body.receiveShadow = true;
      tg.add(body);
      // Warm interior glow slit
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.25), bunkerGlowMat);
      door.position.set(0, 1.1, 3.9);
      tg.add(door);
      // Ridge poles
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 8.6), tentTrim);
      ridge.position.set(0, 3.6, 0);
      tg.add(ridge);
      group.add(tg);
      registerBoxCollider(tx, tz, 7.2, 8.4, 3.8, ty);
    };

    // 3 Field Tents inside Base Camp
    addArmyTent(-16, 128, Math.PI * 0.5);
    addArmyTent(-16, 114, Math.PI * 0.5);
    addArmyTent(12, 132, Math.PI);

    // Sandbag perimeter wall segments framing Base Camp (with wide open north exit!)
    for (const bx of [-34, -26, -18, 18, 26, 34]) {
      const by = getHeight(bx, 102);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.35, 1.4), sandbagMat);
      wall.position.set(bx, by + 0.68, 102);
      wall.receiveShadow = true;
      group.add(wall);
    }

    // Briefing Table + Map Board inside Camp
    const brY = getHeight(0, 120);
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 2.2), sharedDoorMat);
    tbl.position.set(0, brY + 0.5, 120);
    group.add(tbl);
    const mapTop = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.6),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    mapTop.rotation.x = -Math.PI / 2;
    mapTop.position.set(0, brY + 1.03, 120);
    group.add(mapTop);

    // Glowing Campfire / Field Lantern near Briefing Table
    const fire = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 1.4, 7),
      new THREE.MeshBasicMaterial({ color: 0xff8c1a })
    );
    fire.position.set(4.6, brY + 0.7, 118);
    group.add(fire);

    // Ammo Crates Stack
    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), sharedCrateMat);
      cr.position.set(-4.5 + i * 1.5, brY + 0.55, 122);
      group.add(cr);
    }
  };
  buildBaseCamp();

  buildHangar(-28, 128, 0);
  buildBunker(-20, 96, 0, 0x38bdf8);
  buildBunker(20, 96, 0, 0x38bdf8);
  buildWatchtower(-40, 102, false);
  buildWatchtower(44, 102, false);
  // Indian Flag at Southern Base & Checkpoint
  buildFlag(-12, 112, textures.indiaFlag, 18);
  buildFlag(14, 52, textures.indiaFlag, 14);

  buildHangar(32, -134, Math.PI);
  buildBunker(-24, -104, Math.PI, 0xff5533);
  buildBunker(24, -104, Math.PI, 0xff5533);
  buildBunker(0, -148, Math.PI, 0xff5533);
  buildWatchtower(-46, -106, true);
  buildWatchtower(46, -106, true);
  // Pakistan Flag at Northern Outpost & Checkpoint
  buildFlag(14, -118, textures.pakistanFlag, 18);
  buildFlag(-14, -52, textures.pakistanFlag, 14);

  // Destructible objectives
  addRadarTower(-32, -132, true);
  addRadarTower(32, -112, true);
  addRadarTower(-62, -64, true);

  if (mapId !== 'urban') {
    buildRuinedBuilding(-52, -36, 0.25);
    buildRuinedBuilding(56, 36, 0.55);
    buildRuinedBuilding(68, -42, 0.9);
    buildRuinedBuilding(-48, 48, -0.3);
  }

  // Barrels & supply crates
  const barrelSpots: [number, number][] = [
    [-16, -98], [-14.2, -98], [16, -98], [17.8, -98],
    [32, -52], [-48, -32], [52, 32], [-22, -126],
    [-18, -36], [18, -36], [18, 42], [-18, 42],
  ];
  barrelSpots.forEach(([x, z]) => addBarrel(x, z));

  const crateSpots: [number, number][] = [
    [-16, 112], [14, 110], [-22, 48], [24, 52],
    [-34, -44], [28, -48], [0, -76], [42, 62],
  ];
  crateSpots.forEach(([x, z]) => addSupplyCrate(x, z));

  // --- Functional Zip-Line Towers across River Valley ---
  const buildZipLine = (x1: number, z1: number, x2: number, z2: number) => {
    const y1 = getHeight(x1, z1) + 12.5;
    const y2 = getHeight(x2, z2) + 8.5;
    for (const [tx, ty, tz] of [[x1, y1, z1], [x2, y2, z2]]) {
      const gy = getHeight(tx, tz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, ty - gy, 6), steelMat);
      pole.position.set(tx, gy + (ty - gy) * 0.5, tz);
      group.add(pole);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      beacon.position.set(tx, ty + 0.3, tz);
      group.add(beacon);
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x2, y2, z2)]);
    group.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xe2e8f0 })));
    zipLines.push({ x1, y1, z1, x2, y2, z2 });
  };

  // --- International Airfield Runway & Control Tower (SE quadrant!) ---
  const buildAirfield = (cx: number, cz: number) => {
    const gy = 2.6;
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 150),
      new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.88 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(cx, gy + 0.16, cz);
    runway.receiveShadow = true;
    group.add(runway);
    const markMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    for (let zOff = -62; zOff <= 62; zOff += 18) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 9.5), markMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(cx, gy + 0.19, cz + zOff);
      group.add(dash);
    }
    // Air Traffic Control Tower
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 19, 5.5), concreteMat);
    tower.position.set(cx + 22, gy + 9.5, cz - 18);
    group.add(tower);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, 8.2), facadeMat);
    cab.position.set(cx + 22, gy + 20.5, cz - 18);
    group.add(cab);
    registerBoxCollider(cx + 22, cz - 18, 6.2, 6.2, 23, gy);
  };

  // Build railway line + level crossing, zip-lines, airfield & intersection traffic lights!
  buildRailwayLine(railwayZ);
  if (mapId !== 'urban') {
    buildZipLine(-54, 48, -54, -46);
    buildZipLine(54, -46, 54, 48);
    buildAirfield(235, 118);
  }
  for (const tz of trafficLightState.zPositions) {
    buildTrafficLight(-9.5, tz - 6.5, 0);
    buildTrafficLight(9.5, tz + 6.5, Math.PI);
  }

  // --- Lush GTA / Free Fire Style Nature System (Alpha-Cutout Leaf Trees, Grass Tufts, Mossy Rocks, Bushes!) ---
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.96 });
  const leafCardMat = new THREE.MeshStandardMaterial({
    map: textures.leafCluster,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
    color: mapId === 'desert' ? 0xb5bd68 : 0xffffff,
  });
  const bushCardMat = new THREE.MeshStandardMaterial({
    map: textures.leafCluster,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.85,
    color: mapId === 'desert' ? 0xaab05a : 0xd0e8a2,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockTex,
    color: mapId === 'desert' ? 0xc29368 : 0xdedbd2,
    roughness: 0.92,
  });

  const treeCount = mapId === 'urban' ? 58 : mapId === 'desert' ? 88 : 260;
  const treeTransforms: { x: number; y: number; z: number; s: number; rot: number }[] = [];
  for (let i = 0; i < treeCount * 2 && treeTransforms.length < treeCount; i++) {
    const x = (Math.random() - 0.5) * 900;
    const z = (Math.random() - 0.5) * 900;
    if (mapId === 'urban') {
      if (Math.abs(x) < 16 || Math.abs(Math.abs(x) - 92) < 16) continue;
      if (Math.abs(z) < 16 || Math.abs(Math.abs(z) - 92) < 16) continue;
      if (Math.hypot(x, z) > 36 && Math.hypot(x, z) < 165) continue;
    } else {
      if (Math.abs(x) < 18 || Math.abs(Math.abs(x) - 126) < 32) continue;
      if (Math.abs(Math.abs(z) - 92) < 12 || Math.abs(Math.abs(z) - 190) < 12) continue;
      if (Math.abs(z - railwayZ) < 10) continue;
      if (Math.hypot(x + 118, z - 66) < 55 || Math.hypot(x - 118, z + 64) < 55) continue;
    }
    if (Math.hypot(x, z - 122) < 54 || Math.hypot(x, z + 125) < 54) continue;
    if (Math.hypot(x - 235, z - 118) < 88) continue;
    const y = getRawTerrainHeight(x, z);
    if (y < WATER_LEVEL + 2.0 || y > 32) continue;
    treeTransforms.push({ x, y, z, s: 0.95 + Math.random() * 0.85, rot: Math.random() * Math.PI * 2 });
  }

  const dummy = new THREE.Object3D();
  if (treeTransforms.length > 0) {
    // Tall natural tapered trunks + 3 intersecting alpha-cutout leafy bough planes per tree (ZERO boxy cones!)
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.56, 6.2, 7), trunkMat, treeTransforms.length);
    const leafGeo = new THREE.PlaneGeometry(7.2, 6.8);
    const canopyA = new THREE.InstancedMesh(leafGeo, leafCardMat, treeTransforms.length);
    const canopyB = new THREE.InstancedMesh(leafGeo, leafCardMat, treeTransforms.length);
    const canopyC = new THREE.InstancedMesh(leafGeo, leafCardMat, treeTransforms.length);
    canopyA.castShadow = true;
    canopyB.castShadow = false;
    canopyC.castShadow = false;
    treeTransforms.forEach((tr, i) => {
      dummy.position.set(tr.x, tr.y + 3.0 * tr.s, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.setScalar(tr.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tr.x, tr.y + 6.4 * tr.s, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.set(tr.s, tr.s * 1.05, tr.s);
      dummy.updateMatrix();
      canopyA.setMatrixAt(i, dummy.matrix);

      dummy.rotation.set(0, tr.rot + Math.PI / 3, 0);
      dummy.updateMatrix();
      canopyB.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tr.x, tr.y + 7.2 * tr.s, tr.z);
      dummy.rotation.set(Math.PI / 2.2, tr.rot + Math.PI * 0.66, 0);
      dummy.scale.setScalar(tr.s * 0.92);
      dummy.updateMatrix();
      canopyC.setMatrixAt(i, dummy.matrix);
    });
    group.add(trunkInst, canopyA, canopyB, canopyC);
  }

  // Lush leafy roadside & hillside shrubs / bushes
  const bushCount = mapId === 'urban' ? 60 : 180;
  const bushGeo = new THREE.PlaneGeometry(3.4, 2.6);
  const bushA = new THREE.InstancedMesh(bushGeo, bushCardMat, bushCount);
  const bushB = new THREE.InstancedMesh(bushGeo, bushCardMat, bushCount);
  let bi = 0;
  for (let i = 0; i < bushCount * 2 && bi < bushCount; i++) {
    const bx = (Math.random() - 0.5) * 640;
    const bz = (Math.random() - 0.5) * 640;
    if (Math.abs(bx) < 13 || Math.abs(bz - railwayZ) < 6) continue;
    const by = getRawTerrainHeight(bx, bz);
    if (by < WATER_LEVEL + 0.8 || by > 24) continue;
    const bs = 0.85 + Math.random() * 0.8;
    const br = Math.random() * Math.PI;
    dummy.position.set(bx, by + 0.95 * bs, bz);
    dummy.rotation.set(0, br, 0);
    dummy.scale.setScalar(bs);
    dummy.updateMatrix();
    bushA.setMatrixAt(bi, dummy.matrix);
    dummy.rotation.set(0, br + Math.PI / 2, 0);
    dummy.updateMatrix();
    bushB.setMatrixAt(bi, dummy.matrix);
    bi++;
  }
  bushA.count = bi; bushB.count = bi;
  group.add(bushA, bushB);

  // Mossy textured granite boulders
  const rockCount = mapId === 'urban' ? 28 : 190;
  const rockTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }[] = [];
  for (let i = 0; i < rockCount * 2 && rockTransforms.length < rockCount; i++) {
    const x = (Math.random() - 0.5) * 860;
    const z = (Math.random() - 0.5) * 860;
    if (Math.abs(x) < 18 || Math.abs(Math.abs(x) - 126) < 28) continue;
    if (Math.hypot(x, z - 122) < 46 || Math.hypot(x, z + 125) < 48) continue;
    const y = getRawTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.4 || y > 48) continue;
    rockTransforms.push({ x, y, z, sx: 0.9 + Math.random() * 1.9, sy: 0.65 + Math.random() * 1.2, sz: 0.9 + Math.random() * 1.8, rot: Math.random() * Math.PI * 2 });
  }
  if (rockTransforms.length > 0) {
    // Organically noise-displaced procedural boulder mesh with PBR normal map & per-instance tinting!
    rockMat.normalMap = textures.rockNormal;
    rockMat.normalScale = new THREE.Vector2(1.15, 1.15);
    const rockInst = new THREE.InstancedMesh(createProceduralBoulderGeometry(2.1, 2), rockMat, rockTransforms.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    const tint = new THREE.Color();
    rockTransforms.forEach((rt, i) => {
      dummy.position.set(rt.x, rt.y + rt.sy * 0.42, rt.z);
      dummy.rotation.set(0.2 * rt.rot, rt.rot, 0.1 * rt.rot);
      dummy.scale.set(rt.sx, rt.sy, rt.sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      const shade = 0.78 + ((i * 37) % 100) / 250;
      tint.setRGB(shade, shade * (mapId === 'desert' ? 0.92 : 0.98), shade * (mapId === 'desert' ? 0.8 : 0.94));
      rockInst.setColorAt(i, tint);
    });
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    group.add(rockInst);
  }

  // --- Instanced Procedural Jersey Highway Barriers (beveled extrusions in 1 draw call!) ---
  const barrierPositions: { x: number; z: number; ry: number }[] = [];
  for (let z = -140; z <= 140; z += 14) {
    if (Math.abs(z) < 30 || Math.abs(z - railwayZ) < 10) continue; // leave bridge & rail crossing clear
    if (mapId === 'urban' && Math.abs(Math.abs(z) - 92) < 14) continue;
    barrierPositions.push({ x: -10.8, z, ry: 0 });
    barrierPositions.push({ x: 10.8, z, ry: 0 });
  }
  if (barrierPositions.length > 0) {
    const barrierInst = new THREE.InstancedMesh(
      createJerseyBarrierGeometry(4.4),
      concreteMat,
      barrierPositions.length
    );
    barrierInst.castShadow = true;
    barrierInst.receiveShadow = true;
    barrierPositions.forEach((bp, i) => {
      dummy.position.set(bp.x, getHeight(bp.x, bp.z), bp.z);
      dummy.rotation.set(0, bp.ry, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      barrierInst.setMatrixAt(i, dummy.matrix);
    });
    group.add(barrierInst);
  }

  // --- Instanced Emissive Highway Cat's-Eye Reflectors (glow cleanly with UnrealBloomPass!) ---
  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: new THREE.Color(0xffb703),
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.2,
  });
  nightEmissives.push(markerMat);
  const markerPositions: { x: number; z: number }[] = [];
  for (let z = -155; z <= 155; z += 12) {
    if (Math.abs(z - railwayZ) < 6) continue;
    markerPositions.push({ x: -8.2, z });
    markerPositions.push({ x: 8.2, z });
  }
  const markerInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.28, 0.12, 0.52),
    markerMat,
    markerPositions.length
  );
  markerPositions.forEach((mp, i) => {
    dummy.position.set(mp.x, getHeight(mp.x, mp.z) + 0.08, mp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    markerInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(markerInst);

  // --- Procedural Satellite Comm Stations (Lathed Dish + Silo + Bunker Arch + Emissive Rings) ---
  const allyComm = createProceduralCommStation(textures, true);
  allyComm.group.position.set(-42, getHeight(-42, 126), 126);
  allyComm.group.rotation.y = 0.35;
  group.add(allyComm.group);
  radarDishes.push(allyComm.dishPivot);
  nightEmissives.push(allyComm.beaconMat);
  colliders.push({ x: -42, z: 126, halfW: 5.5, halfD: 4.5, height: 6.5, baseY: getHeight(-42, 126) });

  const enemyComm = createProceduralCommStation(textures, false);
  enemyComm.group.position.set(42, getHeight(42, -130), -130);
  enemyComm.group.rotation.y = Math.PI - 0.35;
  group.add(enemyComm.group);
  radarDishes.push(enemyComm.dishPivot);
  nightEmissives.push(enemyComm.beaconMat);
  colliders.push({ x: 42, z: -130, halfW: 5.5, halfD: 4.5, height: 6.5, baseY: getHeight(42, -130) });

  // --- Painted Alpha-Cutout Wild Tall Grass Meadow Tufts (ZERO flat green cones!) ---
  const grassCount = mapId === 'urban' ? 120 : mapId === 'desert' ? 220 : 460;
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grassBlade,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    color: mapId === 'desert' ? 0xd9c275 : 0xffffff,
    roughness: 0.9,
  });
  const grassGeo = new THREE.PlaneGeometry(3.2, 2.2);
  const grassA = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const grassB = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  let gi = 0;
  for (let i = 0; i < grassCount * 2 && gi < grassCount; i++) {
    const gx = (Math.random() - 0.5) * 560;
    const gz = (Math.random() - 0.5) * 560;
    if (Math.abs(gx) < 12 || Math.abs(Math.abs(gx) - 126) < 9 || Math.abs(gz - railwayZ) < 6) continue;
    if (mapId === 'urban' && (Math.abs(gz) < 12 || Math.abs(Math.abs(gz) - 92) < 12)) continue;
    const gy = getRawTerrainHeight(gx, gz);
    if (gy < WATER_LEVEL + 0.5 || gy > 26) continue;
    const gs = 0.8 + Math.random() * 0.9;
    const gr = Math.random() * Math.PI;
    dummy.position.set(gx, gy + 0.85 * gs, gz);
    dummy.rotation.set(0, gr, 0);
    dummy.scale.setScalar(gs);
    dummy.updateMatrix();
    grassA.setMatrixAt(gi, dummy.matrix);
    dummy.rotation.set(0, gr + Math.PI / 2, 0);
    dummy.updateMatrix();
    grassB.setMatrixAt(gi, dummy.matrix);
    gi++;
  }
  grassA.count = gi; grassB.count = gi;
  group.add(grassA, grassB);

  // --- Overhead Military Cargo Plane (like screenshot 3!) ---
  const cargoPlane = new THREE.Group();
  const cpMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.58, metalness: 0.35 });
  const cpBody = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.85, 18, 10), cpMat);
  cpBody.rotation.x = Math.PI / 2; cargoPlane.add(cpBody);
  const cpWing = new THREE.Mesh(new THREE.BoxGeometry(25, 0.55, 3.6), cpMat);
  cpWing.position.set(0, 1.2, -0.5); cargoPlane.add(cpWing);
  const cpTail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 4.0), cpMat);
  cpTail.position.set(0, 3.1, 7.6); cargoPlane.add(cpTail);
  cargoPlane.position.set(-140, 118, -120);
  group.add(cargoPlane);

  // --- Environment Time & Mood ---
  const setEnvTime = (time: EnvTime, scRef: THREE.Scene) => {
    const isNight = time === 'night';
    if (!isNight && mapId === 'desert') {
      // Dramatic Golden-Hour Sunset w/ glowing Mie halo
      skyMat.uniforms.topColor.value.setHex(0x1f3d7a);
      skyMat.uniforms.midColor.value.setHex(0xd47d4a);
      skyMat.uniforms.horizonColor.value.setHex(0xffcb80);
      skyMat.uniforms.bottomColor.value.setHex(0x7c5a37);
      skyMat.uniforms.sunDir.value.set(0.65, 0.24, 0.48).normalize();
      skyMat.uniforms.sunColor.value.setHex(0xffc978);
      skyMat.uniforms.sunStrength.value = 1.25;
      scRef.fog = new THREE.FogExp2(0xe2ad76, 0.0024);
      sunLight.color.setHex(0xffc87c);
      sunLight.intensity = 2.25;
      sunLight.position.set(160, 88, 120);
      hemiLight.color.setHex(0xffdca8);
      hemiLight.groundColor.setHex(0x754e2e);
      hemiLight.intensity = 0.95;
      sunDisc.visible = true;
      sunDisc.position.set(270, 95, 200);
      moonDisc.visible = false;
      stars.visible = false;
      godRays.visible = true;
      rayMat.color.setHex(0xffc982);
      rayMat.opacity = 0.07;
      cloudMat.color.setHex(0xffe0ba);
    } else if (!isNight) {
      // Vivid Photorealistic Clear Daylight + Warm Horizon Haze
      skyMat.uniforms.topColor.value.setHex(0x0f4fa8);
      skyMat.uniforms.midColor.value.setHex(0x5da4e8);
      skyMat.uniforms.horizonColor.value.setHex(0xf7ead2);
      skyMat.uniforms.bottomColor.value.setHex(0x4a633b);
      skyMat.uniforms.sunDir.value.set(0.55, 0.48, 0.36).normalize();
      skyMat.uniforms.sunColor.value.setHex(0xfff4cf);
      skyMat.uniforms.sunStrength.value = 1.1;
      scRef.fog = new THREE.FogExp2(0xd5e3ee, 0.00145);
      sunLight.color.setHex(0xfff3d8);
      sunLight.intensity = 2.2;
      sunLight.position.set(130, 165, 90);
      hemiLight.color.setHex(0xcbe6ff);
      hemiLight.groundColor.setHex(0x5d6138);
      hemiLight.intensity = 1.05;
      sunDisc.visible = true;
      sunDisc.position.set(260, 210, 180);
      moonDisc.visible = false;
      stars.visible = false;
      godRays.visible = true;
      rayMat.color.setHex(0xfff2cc);
      rayMat.opacity = 0.055;
      cloudMat.color.setHex(0xffffff);
      waterMat.color.setHex(0x2e82ab);
    } else {
      // Atmospheric Moonlight Night Ops
      skyMat.uniforms.topColor.value.setHex(0x040814);
      skyMat.uniforms.midColor.value.setHex(0x0e1c36);
      skyMat.uniforms.horizonColor.value.setHex(0x1e304c);
      skyMat.uniforms.bottomColor.value.setHex(0x060910);
      skyMat.uniforms.sunStrength.value = 0.0;
      scRef.fog = new THREE.FogExp2(0x111a2c, 0.0036);
      sunLight.color.setHex(0x88b4ff);
      sunLight.intensity = 0.72;
      sunLight.position.set(-120, 145, -100);
      hemiLight.color.setHex(0x3a5a8c);
      hemiLight.groundColor.setHex(0x101720);
      hemiLight.intensity = 0.52;
      sunDisc.visible = false;
      moonDisc.visible = true;
      stars.visible = true;
      godRays.visible = false;
      cloudMat.color.setHex(0x253042);
      waterMat.color.setHex(0x0f2a42);
    }
    ambientLight.intensity = isNight ? 0.18 : 0.28;
    nightLights.forEach((l) => (l.intensity = isNight ? 3.4 : 0));
    nightEmissives.forEach((m) => (m.emissiveIntensity = isNight ? (m === facadeMat ? 1.35 : 3.0) : m === facadeMat ? 0.14 : 0.85));
    lampBulbs.forEach((b) => b.color.setHex(isNight ? 0xffe4a8 : 0xd0d4d8));
    spotlights.forEach((sp) => (sp.children[1].visible = isNight));
  };

  const waterMat = waterMesh.material as THREE.MeshStandardMaterial;
  let currentEnv: EnvTime = initialEnv;
  const setWeather = (weather: WeatherMode, scRef: THREE.Scene) => {
    const isNight = currentEnv === 'night';
    const isWet = weather === 'rain' || weather === 'storm';

    // Wet reflective roads during rain & storm!
    roadMat.roughness = isWet ? 0.16 : 0.78;
    roadMat.metalness = isWet ? 0.56 : 0.16;
    roadMat.envMapIntensity = isWet ? 2.2 : 1.0;
    roadMat.needsUpdate = true;

    sidewalkMat.roughness = isWet ? 0.28 : 0.92;
    sidewalkMat.needsUpdate = true;

    if (weather === 'fog') {
      scRef.fog = new THREE.FogExp2(isNight ? 0x1e293b : 0xb8c4cf, 0.0085);
    } else if (weather === 'dust') {
      scRef.fog = new THREE.FogExp2(isNight ? 0x4b3822 : 0xd4a46a, 0.009);
    } else if (weather === 'storm') {
      scRef.fog = new THREE.FogExp2(isNight ? 0x0b1018 : 0x4a5562, 0.0052);
    } else if (weather === 'rain') {
      scRef.fog = new THREE.FogExp2(isNight ? 0x101826 : 0x708090, 0.0036);
    } else {
      scRef.fog = new THREE.FogExp2(
        isNight ? 0x0f1826 : mapId === 'desert' ? 0xd9a774 : 0xaad0ee,
        isNight ? 0.0022 : 0.0014
      );
    }
    if (isWet) {
      cloudMat.color.setHex(weather === 'storm' ? 0x475569 : 0x8b98a8);
    } else {
      cloudMat.color.setHex(isNight ? 0x263242 : 0xf6f4ee);
    }
  };

  setEnvTime(initialEnv, scene);
  const baseSetEnv = setEnvTime;
  const setEnvWrapped = (time: EnvTime, scRef: THREE.Scene) => {
    currentEnv = time;
    baseSetEnv(time, scRef);
  };

  const update = (dt: number, elapsed: number) => {
    spotlights.forEach((sp, i) => {
      sp.rotation.y = Math.sin(elapsed * 0.48 + i * 1.9) * 1.35 + (i % 2 === 0 ? 0 : Math.PI);
    });
    radarDishes.forEach((d, i) => (d.rotation.y += dt * (0.9 + (i % 3) * 0.2)));
    turbineRotors.forEach((r, i) => (r.rotation.z -= dt * (0.85 + (i % 2) * 0.25)));
    // Slow sweeping cargo plane flight across the valley sky
    const pa = elapsed * 0.085;
    cargoPlane.position.set(Math.sin(pa) * 260, 118, Math.cos(pa) * 210);
    cargoPlane.rotation.y = pa + Math.PI / 2;

    // Cycle Traffic Lights: GREEN (6s) -> YELLOW (2s) -> RED (5s)
    trafficLightState.timer = (trafficLightState.timer + dt) % 13;
    const tMod = trafficLightState.timer;
    trafficLightState.phase = tMod < 6 ? 'green' : tMod < 8 ? 'yellow' : 'red';
    for (const tl of trafficLightSets) {
      tl.green.color.setHex(trafficLightState.phase === 'green' ? 0x22ff55 : 0x112b17);
      tl.yellow.color.setHex(trafficLightState.phase === 'yellow' ? 0xfacc15 : 0x2e2810);
      tl.red.color.setHex(trafficLightState.phase === 'red' ? 0xff2b2b : 0x2f1212);
    }

    clouds.position.x = Math.sin(elapsed * 0.02) * 28;
    // Animate shimmering river water ripples & sunlit drifting dust motes!
    textures.waterRipple.offset.x = (elapsed * 0.035) % 1;
    textures.waterRipple.offset.y = Math.sin(elapsed * 0.25) * 0.05;
    textures.waterNormal.offset.x = (-elapsed * 0.028) % 1;
    textures.waterNormal.offset.y = (elapsed * 0.015) % 1;
    motes.position.x = Math.sin(elapsed * 0.14) * 14;
    motes.position.y = Math.cos(elapsed * 0.22) * 2.2;
    flagMeshes.forEach((fm, i) => (fm.rotation.y = Math.sin(elapsed * 2.8 + i) * 0.14));
  };

  const dispose = (scRef: THREE.Scene) => {
    scRef.remove(group, sunLight, hemiLight, ambientLight);
    nightLights.forEach((l) => scRef.remove(l));
  };

  return {
    group,
    mapId,
    railwayZ,
    zipLines,
    crossingGates,
    crossingBeacons,
    trafficLightState,
    colliders,
    destructibles,
    spotlights,
    nightLights,
    nightEmissives,
    skyMat,
    sunLight,
    hemiLight,
    ambientLight,
    stars,
    clouds,
    sunDisc,
    moonDisc,
    waterMesh,
    radarDishes,
    flagMeshes,
    turbineRotors,
    cargoPlane,
    getHeight,
    getRawTerrainHeight,
    getNormal,
    isOnBridge,
    setEnvTime: setEnvWrapped,
    setWeather,
    update,
    dispose,
  };
}
