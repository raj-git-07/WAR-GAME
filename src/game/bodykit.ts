import * as THREE from 'three';
import { PlayerUnitType } from '../types';
import { ModelParts } from './models';
import {
  CarSkin,
  HeadlightStyle,
  populateWheelVisuals,
  SportsCarRig,
  TaillightStyle,
  TireStyle,
  WheelDesign,
} from './supercar';

export type PaintPresetId =
  | 'default'
  | 'stealth'
  | 'desert'
  | 'arctic'
  | 'crimson'
  | 'saffron'
  | 'cyber'
  | 'toxic'
  | 'gold'
  | 'custom';

export type FinishType = 'matte' | 'tactical' | 'gloss' | 'chrome';
export type ArmorKitStyle = 'stock' | 'kit1' | 'kit2';
export type AddonStyle = 'none' | 'addon1' | 'addon2';
export type DecalStyle = 'none' | 'stripes' | 'chevron';
export type RimStyle = 'stock' | 'gold' | 'neon' | 'stealth';

export interface BodyKitConfig {
  paint: PaintPresetId;
  customColor: string;
  accentColor: string;
  finish: FinishType;
  armorKit: ArmorKitStyle;
  addon: AddonStyle;
  underglow: boolean;
  decal: DecalStyle;
  rims: RimStyle;
  // Detailed Sports Car options
  wheelDesign?: WheelDesign;
  tireStyle?: TireStyle;
  headlightStyle?: HeadlightStyle;
  taillightStyle?: TaillightStyle;
  carSkin?: CarSkin;
}

export type BodyKitMap = Record<PlayerUnitType, BodyKitConfig>;

export const ALL_CUSTOM_UNITS: PlayerUnitType[] = [
  'tank',
  'helicopter',
  'soldier',
  'apc',
  'truck',
  'bike',
  'sportscar',
  'boat',
];

export const UNIT_LABELS: Record<PlayerUnitType, { name: string; icon: string; kit1: string; kit2: string; addon1: string; addon2: string }> = {
  tank: {
    name: 'TANK',
    icon: '⛨',
    kit1: 'ERA BRICKS',
    kit2: 'DOZER + CAGE',
    addon1: 'TWIN EXHAUST',
    addon2: 'ATGM RACK',
  },
  helicopter: {
    name: 'HELI',
    icon: '✦',
    kit1: 'STEALTH PODS',
    kit2: 'GUNSHIP PRO',
    addon1: 'RADAR DOME',
    addon2: 'FLARE PODS',
  },
  soldier: {
    name: 'SOLDIER',
    icon: '⌖',
    kit1: 'HEAVY ARMOR',
    kit2: 'GHOST SPEC',
    addon1: 'JETPACK',
    addon2: 'HERO CAPE',
  },
  apc: {
    name: 'APC',
    icon: '▤',
    kit1: 'RAM WEDGE',
    kit2: 'BUNKER SPEC',
    addon1: 'TOW TUBES',
    addon2: 'SIDE PIPES',
  },
  truck: {
    name: 'TRUCK',
    icon: '▰',
    kit1: 'BULLBAR PRO',
    kit2: 'ARMOR RIG',
    addon1: 'STACK PIPES',
    addon2: 'CARGO WING',
  },
  bike: {
    name: 'BIKE',
    icon: '⚡',
    kit1: 'STREETFIGHT',
    kit2: 'SPIKE GUARD',
    addon1: 'TAIL FIN',
    addon2: 'NITRO TANKS',
  },
  sportscar: {
    name: 'CAR',
    icon: '🏎',
    kit1: 'WIDEBODY',
    kit2: 'GT3 AERO',
    addon1: 'GT WING',
    addon2: 'DUCKTAIL',
  },
  boat: {
    name: 'BOAT',
    icon: '⛵',
    kit1: 'TORPEDO BOW',
    kit2: 'GUNBOAT',
    addon1: 'HYDRO WING',
    addon2: 'TWIN TURBO',
  },
};

export const PAINT_PRESETS: { id: PaintPresetId; label: string; color: string }[] = [
  { id: 'default', label: 'FACTORY', color: '#4b5e36' },
  { id: 'stealth', label: 'STEALTH', color: '#181c22' },
  { id: 'desert', label: 'DESERT', color: '#c29b61' },
  { id: 'arctic', label: 'ARCTIC', color: '#e2e8f0' },
  { id: 'crimson', label: 'CRIMSON', color: '#b91c1c' },
  { id: 'saffron', label: 'SAFFRON', color: '#f97316' },
  { id: 'cyber', label: 'CYBER', color: '#0284c7' },
  { id: 'toxic', label: 'TOXIC', color: '#16a34a' },
  { id: 'gold', label: 'ROYAL', color: '#d4af37' },
];

export const ACCENT_SWATCHES = [
  '#ff9933',
  '#38bdf8',
  '#ef4444',
  '#4ade80',
  '#facc15',
  '#a855f7',
  '#f8fafc',
  '#ec4899',
];

const STORAGE_KEY = 'ot_bodykits_v1';

export function getDefaultBodyKit(): BodyKitConfig {
  return {
    paint: 'default',
    customColor: '#3b82f6',
    accentColor: '#ff9933',
    finish: 'tactical',
    armorKit: 'stock',
    addon: 'none',
    underglow: false,
    decal: 'none',
    rims: 'stock',
    wheelDesign: '5spoke',
    tireStyle: 'street',
    headlightStyle: 'ice',
    taillightStyle: 'crimson',
    carSkin: 'clean',
  };
}

export function createAllDefaultKits(): BodyKitMap {
  const map = {} as BodyKitMap;
  for (const u of ALL_CUSTOM_UNITS) {
    map[u] = getDefaultBodyKit();
  }
  return map;
}

export function loadBodyKits(): BodyKitMap {
  const defaults = createAllDefaultKits();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<BodyKitMap>;
    for (const u of ALL_CUSTOM_UNITS) {
      if (parsed[u]) {
        defaults[u] = { ...defaults[u], ...parsed[u] };
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return defaults;
}

export function saveBodyKits(map: BodyKitMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage errors */
  }
}

export function randomBodyKit(): BodyKitConfig {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const paints = PAINT_PRESETS.map((p) => p.id).filter((id) => id !== 'default');
  return {
    paint: pick(paints),
    customColor: pick(ACCENT_SWATCHES),
    accentColor: pick(ACCENT_SWATCHES),
    finish: pick<FinishType>(['matte', 'tactical', 'gloss', 'chrome']),
    armorKit: pick<ArmorKitStyle>(['kit1', 'kit2']),
    addon: pick<AddonStyle>(['addon1', 'addon2']),
    underglow: Math.random() > 0.3,
    decal: pick<DecalStyle>(['none', 'stripes', 'chevron']),
    rims: pick<RimStyle>(['stock', 'gold', 'neon', 'stealth']),
    wheelDesign: pick<WheelDesign>(['5spoke', 'mesh', 'turbine']),
    tireStyle: pick<TireStyle>(['street', 'slick', 'offroad']),
    headlightStyle: pick<HeadlightStyle>(['ice', 'amber', 'cyan', 'matrix']),
    taillightStyle: pick<TaillightStyle>(['crimson', 'smoked', 'cyber']),
    carSkin: pick<CarSkin>(['clean', 'racing', 'carbon', 'cyber_grid']),
  };
}

function getFinishProps(finish: FinishType, paint: PaintPresetId): { roughness: number; metalness: number } {
  if (paint === 'gold' && finish === 'tactical') return { roughness: 0.16, metalness: 0.92 };
  switch (finish) {
    case 'matte': return { roughness: 0.88, metalness: 0.1 };
    case 'gloss': return { roughness: 0.18, metalness: 0.68 };
    case 'chrome': return { roughness: 0.09, metalness: 0.96 };
    default: return { roughness: 0.56, metalness: 0.34 };
  }
}

function getPaintHex(cfg: BodyKitConfig): string | null {
  if (cfg.paint === 'default') return null;
  if (cfg.paint === 'custom') return cfg.customColor;
  return PAINT_PRESETS.find((p) => p.id === cfg.paint)?.color ?? null;
}

function shouldSkipRecolor(mat: THREE.MeshStandardMaterial, unit: PlayerUnitType): boolean {
  // Never paint glass, skin, bright lights, or visor optics
  const hex = mat.color.getHex();
  if (mat.transparent && mat.opacity < 0.9) return true;
  if (mat.roughness <= 0.22 && mat.metalness >= 0.78 && hex !== 0x111827 && hex !== 0x991b1b) return true; // glass/canopy
  if (unit === 'soldier' || unit === 'bike') {
    if (hex === 0xc18a62 || hex === 0xc68e63 || hex === 0xa6704b) return true; // skin
  }
  return false;
}

function makeKitMaterial(color: string | number, roughness = 0.42, metalness = 0.55): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeGlowMaterial(hex: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 2.8,
    roughness: 0.15,
    metalness: 0.1,
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  mat: THREE.Material,
  rx = 0, ry = 0, rz = 0
) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number, rb: number, h: number, segs: number,
  x: number, y: number, z: number,
  mat: THREE.Material,
  rx = 0, ry = 0, rz = 0
) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function removeOldBodyKit(root: THREE.Object3D) {
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj.userData?.isBodyKit) toRemove.push(obj);
  });
  toRemove.forEach((obj) => obj.parent?.remove(obj));
}

function buildTankKit(kitRoot: THREE.Group, turretKit: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // ERA Reactive Armor Bricks along side skirts & turret cheeks
    for (const side of [-1, 1]) {
      for (let z = -2.4; z <= 2.4; z += 0.96) {
        addBox(kitRoot, 0.24, 0.48, 0.78, side * 2.18, 1.15, z, bodyMat, 0, 0, side * -0.08);
        addBox(kitRoot, 0.08, 0.14, 0.62, side * 2.31, 1.38, z, accentMat);
      }
      addBox(turretKit, 0.55, 0.52, 0.46, side * 1.48, 0.35, -1.25, bodyMat, 0, side * 0.32, 0);
      addBox(turretKit, 0.36, 0.44, 0.9, side * 1.56, 0.34, 0.15, bodyMat);
    }
    for (let x = -1.2; x <= 1.2; x += 0.8) {
      addBox(kitRoot, 0.68, 0.16, 0.56, x, 1.52, -3.1, bodyMat, 0.46, 0, 0);
    }
  } else if (cfg.armorKit === 'kit2') {
    // Heavy Dozer Plow Blade + Slat Side Armor Cages
    addBox(kitRoot, 4.15, 1.05, 0.28, 0, 0.78, -4.15, darkMat, 0.25, 0, 0);
    addBox(kitRoot, 4.2, 0.18, 0.14, 0, 1.24, -4.22, accentMat);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.14, 0.1, 6.4, side * 2.28, 1.32, 0, darkMat);
      addBox(kitRoot, 0.14, 0.1, 6.4, side * 2.28, 0.96, 0, darkMat);
      for (let z = -2.8; z <= 2.8; z += 1.12) {
        addBox(kitRoot, 0.22, 0.72, 0.1, side * 2.24, 1.14, z, darkMat);
      }
      addBox(kitRoot, 0.28, 0.22, 0.95, side * 1.05, 1.1, -3.65, darkMat);
    }
    // Extended rear armored bustle rack
    addBox(turretKit, 2.7, 0.5, 0.85, 0, 0.5, 2.75, darkMat);
  }

  if (cfg.addon === 'addon1') {
    // Twin Armored Rear Exhaust Stacks
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.16, 0.18, 1.55, 8, side * 1.05, 2.35, 2.7, darkMat, -0.18, 0, 0);
      addCyl(kitRoot, 0.18, 0.18, 0.18, 8, side * 1.05, 3.06, 2.84, accentMat, -0.18, 0, 0);
    }
  } else if (cfg.addon === 'addon2') {
    // Roof-mounted ATGM Missile Pod Rack
    addBox(turretKit, 1.05, 0.62, 1.35, -1.52, 1.08, 0.55, darkMat);
    for (const mx of [-1.72, -1.32]) {
      for (const my of [0.95, 1.2]) {
        addCyl(turretKit, 0.11, 0.11, 1.48, 8, mx, my, 0.5, accentMat, Math.PI / 2, 0, 0);
      }
    }
  }

  if (cfg.decal === 'stripes') {
    for (const x of [-0.45, 0.45]) {
      addBox(kitRoot, 0.26, 0.08, 6.2, x, 1.72, 0, accentMat);
      addBox(turretKit, 0.22, 0.06, 3.4, x, 0.8, 0.05, accentMat);
    }
  } else if (cfg.decal === 'chevron') {
    addBox(kitRoot, 1.7, 0.09, 0.28, -0.65, 1.54, -2.95, accentMat, 0.46, 0.45, 0);
    addBox(kitRoot, 1.7, 0.09, 0.28, 0.65, 1.54, -2.95, accentMat, 0.46, -0.45, 0);
  }

  if (cfg.underglow) {
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.14, 0.12, 6.1, side * 1.98, 0.34, 0, glowMat);
    }
    addBox(kitRoot, 3.6, 0.12, 0.14, 0, 0.34, -3.15, glowMat);
    addBox(kitRoot, 3.6, 0.12, 0.14, 0, 0.34, 3.15, glowMat);
  }
}

function buildHeliKit(kitRoot: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // Stealth faceted cheek sponsons + chin armor
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.65, 0.9, 3.6, side * 1.15, -0.05, -0.4, bodyMat, 0, side * -0.1, side * 0.28);
      addBox(kitRoot, 0.14, 0.22, 3.4, side * 1.48, -0.05, -0.4, accentMat);
    }
    addBox(kitRoot, 1.55, 0.45, 2.2, 0, -0.48, -3.2, darkMat, -0.18, 0, 0);
  } else if (cfg.armorKit === 'kit2') {
    // Gunship Pro: Extended stub wings + heavy dual minigun pods + missile rails
    addBox(kitRoot, 8.2, 0.24, 1.05, 0, 0.12, -0.4, darkMat);
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.38, 0.42, 2.35, 10, side * 3.7, -0.35, -0.75, darkMat, Math.PI / 2, 0, 0);
      addCyl(kitRoot, 0.16, 0.16, 2.1, 8, side * 3.7, -0.35, -2.05, accentMat, Math.PI / 2, 0, 0);
      addBox(kitRoot, 0.16, 0.95, 1.15, side * 4.15, 0.25, -0.4, accentMat, 0, 0, side * -0.2);
    }
  }

  if (cfg.addon === 'addon1') {
    // Mast-mounted Longbow radar dome above rotor
    addCyl(kitRoot, 0.18, 0.18, 0.55, 8, 0, 2.28, -0.1, darkMat);
    addCyl(kitRoot, 0.95, 0.85, 0.42, 12, 0, 2.66, -0.1, bodyMat);
    addCyl(kitRoot, 0.98, 0.98, 0.1, 12, 0, 2.66, -0.1, accentMat);
  } else if (cfg.addon === 'addon2') {
    // Rear flare dispenser pods + twin swept tail winglets
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.38, 0.45, 1.5, side * 0.72, 0.62, 5.1, darkMat);
      addBox(kitRoot, 0.16, 1.15, 0.8, side * 1.48, 0.95, 8.75, accentMat, 0, 0, side * -0.22);
    }
  }

  if (cfg.decal === 'stripes') {
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.32, 0.32, 5.8, side * 2.4, 0.32, -0.4, accentMat);
    }
    addBox(kitRoot, 0.32, 0.2, 6.2, 0, 0.96, 6.1, accentMat);
  } else if (cfg.decal === 'chevron') {
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.14, 0.95, 1.45, side * 0.98, 0.25, -1.6, accentMat, 0.35, 0, 0);
    }
  }

  if (cfg.underglow) {
    addBox(kitRoot, 1.25, 0.1, 4.6, 0, -0.78, 0.2, glowMat);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.12, 0.1, 4.4, side * 1.15, -1.35, -0.35, glowMat);
    }
  }
}

function buildSoldierKit(torsoKit: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // Heavy Juggernaut Pauldrons + Collar Shield
    for (const side of [-1, 1]) {
      addBox(torsoKit, 0.26, 0.26, 0.38, side * 0.41, 0.24, 0, bodyMat, 0, 0, side * -0.22);
      addBox(torsoKit, 0.28, 0.06, 0.34, side * 0.43, 0.34, 0, accentMat, 0, 0, side * -0.22);
    }
    addBox(torsoKit, 0.56, 0.14, 0.42, 0, 0.31, 0.02, darkMat);
    addBox(torsoKit, 0.42, 0.34, 0.08, 0, 0.05, -0.24, bodyMat);
  } else if (cfg.armorKit === 'kit2') {
    // Ghost Spec: Sleek shoulder shroud + glowing tactical visor + dual hip blades
    addBox(torsoKit, 0.72, 0.12, 0.42, 0, 0.28, 0.04, darkMat);
    addBox(torsoKit, 0.3, 0.07, 0.08, 0, 0.56, -0.2, glowMat);
    addBox(torsoKit, 0.08, 0.36, 0.08, -0.28, 0.16, 0.26, accentMat, 0, 0, 0.25);
    addBox(torsoKit, 0.08, 0.36, 0.08, 0.28, 0.16, 0.26, accentMat, 0, 0, -0.25);
  }

  if (cfg.addon === 'addon1') {
    // Twin-nozzle Tactical Jetpack with glowing thrusters!
    addBox(torsoKit, 0.48, 0.48, 0.2, 0, 0.08, 0.39, darkMat);
    for (const side of [-1, 1]) {
      addCyl(torsoKit, 0.09, 0.11, 0.46, 8, side * 0.18, 0.04, 0.46, bodyMat);
      addCyl(torsoKit, 0.08, 0.03, 0.22, 8, side * 0.18, -0.28, 0.46, glowMat);
      addBox(torsoKit, 0.28, 0.06, 0.16, side * 0.26, 0.24, 0.44, accentMat, 0, side * -0.25, side * -0.2);
    }
  } else if (cfg.addon === 'addon2') {
    // Flowing Hero / Commando Cape
    addBox(torsoKit, 0.62, 0.96, 0.06, 0, -0.22, 0.38, accentMat, 0.18, 0, 0);
    addBox(torsoKit, 0.68, 0.1, 0.1, 0, 0.25, 0.3, darkMat);
  }

  if (cfg.decal === 'stripes') {
    addBox(torsoKit, 0.07, 0.48, 0.4, 0.14, 0.04, 0, accentMat);
    addBox(torsoKit, 0.07, 0.48, 0.4, -0.14, 0.04, 0, accentMat);
  } else if (cfg.decal === 'chevron') {
    addBox(torsoKit, 0.24, 0.07, 0.06, 0, 0.1, -0.22, accentMat, 0, 0, 0.45);
    addBox(torsoKit, 0.24, 0.07, 0.06, 0, 0.1, -0.22, accentMat, 0, 0, -0.45);
  }

  if (cfg.underglow) {
    addBox(torsoKit, 0.28, 0.05, 0.05, 0, 0.56, -0.21, glowMat);
    for (const side of [-1, 1]) {
      addBox(torsoKit, 0.07, 0.24, 0.07, side * 0.36, 0.22, 0, glowMat);
    }
  }
}

function buildApcKit(kitRoot: THREE.Group, turretKit: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // V-shape steel ramming wedge + side cages
    addBox(kitRoot, 2.95, 0.85, 0.3, -0.7, 0.88, -3.75, darkMat, 0, 0.4, 0);
    addBox(kitRoot, 2.95, 0.85, 0.3, 0.7, 0.88, -3.75, darkMat, 0, -0.4, 0);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.18, 0.75, 5.8, side * 1.72, 1.38, 0.1, darkMat);
      addBox(kitRoot, 0.22, 0.12, 5.8, side * 1.75, 1.76, 0.1, accentMat);
    }
  } else if (cfg.armorKit === 'kit2') {
    // Bunker Spec: roof floodlight bar + heavy armor skirt + spare wheel rack
    addBox(kitRoot, 2.2, 0.22, 0.28, 0, 2.35, -2.55, darkMat);
    addBox(kitRoot, 2.0, 0.14, 0.14, 0, 2.35, -2.72, glowMat);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.32, 0.82, 5.8, side * 1.62, 1.48, 0.1, bodyMat);
    }
    addCyl(kitRoot, 0.56, 0.56, 0.4, 12, 0, 1.42, 3.28, darkMat, Math.PI / 2, 0, 0);
  }

  if (cfg.addon === 'addon1') {
    addBox(turretKit, 0.55, 0.45, 1.3, 1.05, 0.58, 0, darkMat);
    addCyl(turretKit, 0.1, 0.1, 1.45, 8, 1.05, 0.58, -0.1, accentMat, Math.PI / 2, 0, 0);
  } else if (cfg.addon === 'addon2') {
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.11, 0.11, 1.6, 8, side * 1.35, 2.55, 2.35, darkMat, -0.12, 0, 0);
      addCyl(kitRoot, 0.12, 0.12, 0.15, 8, side * 1.35, 3.3, 2.45, accentMat, -0.12, 0, 0);
    }
  }

  if (cfg.decal === 'stripes') {
    for (const x of [-0.45, 0.45]) addBox(kitRoot, 0.22, 0.06, 5.9, x, 2.15, 0, accentMat);
  } else if (cfg.decal === 'chevron') {
    addBox(kitRoot, 1.3, 0.08, 0.26, -0.48, 1.45, -3.28, accentMat, 0.55, 0.4, 0);
    addBox(kitRoot, 1.3, 0.08, 0.26, 0.48, 1.45, -3.28, accentMat, 0.55, -0.4, 0);
  }

  if (cfg.underglow) {
    for (const side of [-1, 1]) addBox(kitRoot, 0.12, 0.1, 5.8, side * 1.6, 0.42, 0, glowMat);
  }
}

function buildTruckKit(kitRoot: THREE.Group, cfg: BodyKitConfig, _bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // Bullbar bumper + windshield armor grate + roof light bar
    addBox(kitRoot, 2.65, 0.95, 0.22, 0, 1.38, -3.62, darkMat);
    addBox(kitRoot, 2.7, 0.14, 0.12, 0, 1.82, -3.72, accentMat);
    addBox(kitRoot, 2.15, 0.18, 0.22, 0, 3.02, -2.95, darkMat);
    addBox(kitRoot, 1.9, 0.12, 0.1, 0, 3.02, -3.08, glowMat);
    for (let x = -0.8; x <= 0.8; x += 0.4) {
      addBox(kitRoot, 0.06, 0.7, 0.08, x, 2.35, -3.45, darkMat);
    }
  } else if (cfg.armorKit === 'kit2') {
    // Heavy armor rig side skirts + beefy bumpers
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.28, 0.72, 6.8, side * 1.38, 1.25, 0.1, darkMat);
      addBox(kitRoot, 0.3, 0.12, 6.8, side * 1.4, 1.56, 0.1, accentMat);
    }
    addBox(kitRoot, 2.7, 0.65, 0.4, 0, 1.0, 3.7, darkMat);
    addBox(kitRoot, 2.7, 0.72, 0.45, 0, 1.05, -3.65, darkMat);
  }

  if (cfg.addon === 'addon1') {
    // Tall twin semi-truck chrome exhaust stacks behind cab
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.12, 0.12, 2.9, 8, side * 1.24, 2.55, -1.05, makeKitMaterial('#cbd5e1', 0.14, 0.92));
      addCyl(kitRoot, 0.14, 0.14, 0.2, 8, side * 1.24, 3.98, -1.05, accentMat);
    }
  } else if (cfg.addon === 'addon2') {
    // Oversized off-road cargo spoiler wing + rear spare tire
    addBox(kitRoot, 2.68, 0.16, 0.82, 0, 3.65, 3.15, accentMat, -0.15, 0, 0);
    for (const side of [-0.95, 0.95]) addBox(kitRoot, 0.14, 0.52, 0.45, side, 3.4, 3.1, darkMat);
    addCyl(kitRoot, 0.58, 0.58, 0.4, 12, 0, 1.65, 3.65, darkMat, Math.PI / 2, 0, 0);
  }

  if (cfg.decal === 'stripes') {
    for (const x of [-0.42, 0.42]) {
      addBox(kitRoot, 0.22, 0.06, 2.25, x, 2.91, -2.25, accentMat);
      addBox(kitRoot, 0.22, 0.06, 4.35, x, 3.28, 1.25, accentMat);
    }
  } else if (cfg.decal === 'chevron') {
    addBox(kitRoot, 1.2, 0.12, 0.08, -0.42, 1.55, -3.44, accentMat, 0, 0, 0.3);
    addBox(kitRoot, 1.2, 0.12, 0.08, 0.42, 1.55, -3.44, accentMat, 0, 0, -0.3);
  }

  if (cfg.underglow) {
    for (const side of [-1, 1]) addBox(kitRoot, 0.12, 0.1, 6.4, side * 1.32, 0.55, 0, glowMat);
  }
}

function buildBikeKit(kitRoot: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // Streetfighter front fairing + belly pan + handguards
    addBox(kitRoot, 0.72, 0.52, 0.42, 0, 1.38, -0.96, bodyMat, 0.35, 0, 0);
    addBox(kitRoot, 0.74, 0.12, 0.46, 0, 1.56, -1.04, accentMat, 0.35, 0, 0);
    addBox(kitRoot, 0.56, 0.22, 1.05, 0, 0.46, -0.15, darkMat);
    for (const side of [-1, 1]) addBox(kitRoot, 0.28, 0.12, 0.14, side * 0.56, 1.56, -0.78, accentMat);
  } else if (cfg.armorKit === 'kit2') {
    // Spike Guard / armored wide fenders
    addBox(kitRoot, 0.85, 0.38, 0.24, 0, 0.95, -1.38, darkMat, -0.3, 0, 0);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.16, 0.38, 1.35, side * 0.36, 0.88, -0.05, bodyMat);
      addBox(kitRoot, 0.12, 0.1, 1.32, side * 0.44, 1.02, -0.05, accentMat);
    }
    addBox(kitRoot, 0.58, 0.12, 0.85, 0, 1.18, 1.28, darkMat, -0.25, 0, 0);
  }

  if (cfg.addon === 'addon1') {
    // Race tail fin + dual angled exhausts
    addBox(kitRoot, 0.76, 0.08, 0.35, 0, 1.58, 1.28, accentMat, -0.18, 0, 0);
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.06, 0.07, 1.0, 8, side * 0.34, 1.05, 0.88, darkMat, Math.PI / 2 - 0.35, 0, 0);
    }
  } else if (cfg.addon === 'addon2') {
    // Twin Nitro Bottles strapped to rear seat sides
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.09, 0.09, 0.62, 10, side * 0.32, 1.24, 0.62, glowMat, Math.PI / 2 - 0.12, 0, 0);
    }
  }

  if (cfg.decal === 'stripes') {
    addBox(kitRoot, 0.12, 0.06, 1.68, 0, 1.32, 0.06, accentMat);
  } else if (cfg.decal === 'chevron') {
    for (const side of [-1, 1]) addBox(kitRoot, 0.06, 0.24, 0.75, side * 0.26, 1.14, -0.35, accentMat);
  }

  if (cfg.underglow) {
    addBox(kitRoot, 0.35, 0.08, 1.45, 0, 0.36, 0, glowMat);
    for (const z of [-1.18, 1.12]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 16), glowMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0, 0.52, z);
      kitRoot.add(ring);
    }
  }
}

function buildSportsCarKit(kitRoot: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // Widebody Fender Flares + Front Splitter + Side Skirts + Rear Diffuser
    addBox(kitRoot, 2.72, 0.1, 0.72, 0, 0.24, -2.56, darkMat);
    addBox(kitRoot, 2.74, 0.06, 0.16, 0, 0.24, -2.92, accentMat);
    addBox(kitRoot, 2.48, 0.26, 0.42, 0, 0.3, 2.52, darkMat);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.26, 0.14, 3.6, side * 1.34, 0.26, 0, darkMat);
      addBox(kitRoot, 0.28, 0.54, 1.38, side * 1.28, 0.56, -1.62, bodyMat);
      addBox(kitRoot, 0.28, 0.54, 1.38, side * 1.28, 0.56, 1.62, bodyMat);
    }
  } else if (cfg.armorKit === 'kit2') {
    // GT3 Aero: Canards + Vented Hood Scoop + Widebody + Diffuser Fins
    addBox(kitRoot, 2.86, 0.12, 0.85, 0, 0.22, -2.62, darkMat);
    addBox(kitRoot, 1.05, 0.2, 1.35, 0, 0.94, -1.35, darkMat);
    addBox(kitRoot, 0.92, 0.08, 0.25, 0, 1.06, -1.96, accentMat);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.36, 0.07, 0.65, side * 1.36, 0.46, -2.25, accentMat, 0, 0, side * -0.22);
      addBox(kitRoot, 0.34, 0.58, 1.48, side * 1.32, 0.56, -1.62, bodyMat);
      addBox(kitRoot, 0.34, 0.58, 1.48, side * 1.32, 0.56, 1.62, bodyMat);
      addBox(kitRoot, 0.28, 0.14, 3.7, side * 1.4, 0.26, 0, darkMat);
      addBox(kitRoot, 0.06, 0.1, 3.6, side * 1.54, 0.26, 0, accentMat);
    }
    for (let x = -0.9; x <= 0.9; x += 0.45) {
      addBox(kitRoot, 0.08, 0.32, 0.42, x, 0.3, 2.6, accentMat);
    }
  }

  if (cfg.addon === 'addon1') {
    // Huge High-Mount GT Carbon Wing
    addBox(kitRoot, 3.05, 0.12, 0.72, 0, 1.72, 2.45, darkMat, -0.14, 0, 0);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.08, 0.72, 0.32, side * 0.85, 1.35, 2.4, darkMat);
      addBox(kitRoot, 0.08, 0.42, 0.88, side * 1.54, 1.72, 2.45, accentMat);
    }
  } else if (cfg.addon === 'addon2') {
    // Sleek Ducktail Lip + Twin Center Exhausts + Roof Scoop
    addBox(kitRoot, 2.38, 0.28, 0.36, 0, 1.05, 2.62, accentMat, -0.45, 0, 0);
    addBox(kitRoot, 0.52, 0.24, 0.95, 0, 1.42, 0.22, bodyMat);
    for (const sx of [-0.22, 0.22]) {
      addCyl(kitRoot, 0.1, 0.1, 0.42, 10, sx, 0.38, 2.68, makeKitMaterial('#cbd5e1', 0.14, 0.94), Math.PI / 2, 0, 0);
    }
  }

  if (cfg.decal === 'stripes') {
    for (const x of [-0.36, 0.36]) {
      addBox(kitRoot, 0.22, 0.04, 5.2, x, 0.92, 0, accentMat);
      addBox(kitRoot, 0.22, 0.04, 2.28, x, 1.35, 0.15, accentMat);
    }
  } else if (cfg.decal === 'chevron') {
    addBox(kitRoot, 1.25, 0.05, 0.22, -0.44, 0.92, -1.75, accentMat, 0, 0.42, 0);
    addBox(kitRoot, 1.25, 0.05, 0.22, 0.44, 0.92, -1.75, accentMat, 0, -0.42, 0);
  }

  if (cfg.underglow) {
    for (const side of [-1, 1]) addBox(kitRoot, 0.12, 0.09, 4.4, side * 1.42, 0.2, 0, glowMat);
    addBox(kitRoot, 2.4, 0.09, 0.12, 0, 0.2, -2.55, glowMat);
    addBox(kitRoot, 2.4, 0.09, 0.12, 0, 0.2, 2.55, glowMat);
  }
}

function buildBoatKit(kitRoot: THREE.Group, cfg: BodyKitConfig, bodyMat: THREE.Material, darkMat: THREE.Material, accentMat: THREE.Material, glowMat: THREE.Material) {
  if (cfg.armorKit === 'kit1') {
    // Torpedo Bow Ram + Side Sponson Wings
    addBox(kitRoot, 3.25, 0.35, 0.65, 0, 0.62, -4.6, darkMat, 0.25, 0, 0);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.72, 0.38, 4.8, side * 1.72, 0.45, 0.3, bodyMat);
      addBox(kitRoot, 0.16, 0.14, 4.8, side * 2.08, 0.56, 0.3, accentMat);
    }
  } else if (cfg.armorKit === 'kit2') {
    // Gunboat Roll Arch + Front Deck Twin Cannon Mount
    addBox(kitRoot, 2.85, 0.16, 0.35, 0, 2.45, 1.55, darkMat);
    for (const side of [-1, 1]) {
      addBox(kitRoot, 0.18, 1.65, 0.35, side * 1.32, 1.68, 1.55, darkMat);
      addBox(kitRoot, 0.28, 0.48, 5.2, side * 1.5, 0.78, 0.2, bodyMat);
    }
    addCyl(kitRoot, 0.5, 0.6, 0.45, 10, 0, 1.25, -2.8, darkMat);
    for (const gx of [-0.18, 0.18]) {
      addCyl(kitRoot, 0.06, 0.06, 1.6, 8, gx, 1.32, -3.55, accentMat, Math.PI / 2, 0, 0);
    }
  }

  if (cfg.addon === 'addon1') {
    // Rear Hydrofoil Wing
    addBox(kitRoot, 3.65, 0.12, 0.72, 0, 2.15, 2.65, accentMat, -0.1, 0, 0);
    for (const side of [-1.25, 1.25]) addBox(kitRoot, 0.12, 1.35, 0.4, side, 1.48, 2.65, darkMat);
  } else if (cfg.addon === 'addon2') {
    // Twin Racing Turbo Outboard Stacks
    for (const side of [-1, 1]) {
      addCyl(kitRoot, 0.14, 0.18, 1.35, 8, side * 0.68, 1.62, 3.6, darkMat, -0.25, 0, 0);
      addCyl(kitRoot, 0.16, 0.16, 0.16, 8, side * 0.68, 2.24, 3.76, accentMat, -0.25, 0, 0);
    }
  }

  if (cfg.decal === 'stripes') {
    for (const x of [-0.45, 0.45]) addBox(kitRoot, 0.24, 0.06, 5.1, x, 1.05, 0.2, accentMat);
  } else if (cfg.decal === 'chevron') {
    addBox(kitRoot, 1.5, 0.08, 0.26, -0.45, 0.96, -3.6, accentMat, 0, 0.45, 0);
    addBox(kitRoot, 1.5, 0.08, 0.26, 0.45, 0.96, -3.6, accentMat, 0, -0.45, 0);
  }

  if (cfg.underglow) {
    for (const side of [-1, 1]) addBox(kitRoot, 0.12, 0.1, 6.4, side * 1.45, 0.18, 0, glowMat);
  }
}

/**
 * Procedural carbon weave / racing livery / cyber grid texture for car skins.
 */
function createCarSkinTexture(skin: CarSkin, baseHex: string, accentHex: string): THREE.CanvasTexture | null {
  if (skin === 'clean') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  if (skin === 'carbon') {
    ctx.fillStyle = '#14171b';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = alt ? '#232830' : '#0f1216';
        ctx.fillRect(x, y, 4, 8);
        ctx.fillStyle = alt ? '#1a1e24' : '#2a303a';
        ctx.fillRect(x + 4, y, 4, 8);
      }
    }
  } else if (skin === 'racing') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 88, 256, 22);
    ctx.fillRect(0, 146, 256, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(0, 118, 256, 20);
  } else {
    // cyber_grid
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    for (let p = 0; p < 256; p += 32) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tailored AAA customization path for the sculpted mid-engine sports car.
 */
function applySportsCarCustomization(rig: SportsCarRig, cfg: BodyKitConfig) {
  const paintHex = getPaintHex(cfg) ?? '#0e1522';
  const accentHex = cfg.accentColor || '#38bdf8';
  const finishProps = getFinishProps(cfg.finish, cfg.paint);
  const skin: CarSkin = cfg.carSkin ?? 'clean';

  // Clearcoat metallic paint + optional carbon/livery/cyber skin!
  const skinTex = createCarSkinTexture(skin, paintHex, accentHex);
  rig.bodyMat.map = skinTex;
  rig.bodyMat.color.set(skin === 'carbon' ? '#ffffff' : paintHex);
  rig.bodyMat.roughness = cfg.finish === 'matte' ? 0.82 : finishProps.roughness;
  rig.bodyMat.metalness = cfg.finish === 'matte' ? 0.14 : finishProps.metalness;
  rig.bodyMat.clearcoat = cfg.finish === 'matte' ? 0.08 : 1.0;
  rig.bodyMat.clearcoatRoughness = cfg.finish === 'chrome' ? 0.02 : 0.06;
  rig.bodyMat.needsUpdate = true;

  // Rim & caliper finish
  const rimColor =
    cfg.rims === 'gold' ? 0xd4af37 :
    cfg.rims === 'neon' ? new THREE.Color(accentHex).getHex() :
    cfg.rims === 'stealth' ? 0x16181d : 0xd1d8e0;
  rig.rimMat.color.setHex(rimColor);
  rig.rimMat.roughness = cfg.rims === 'stealth' ? 0.58 : 0.18;
  rig.rimMat.metalness = cfg.rims === 'stealth' ? 0.45 : 0.92;
  rig.rimMat.emissive.set(cfg.rims === 'neon' ? accentHex : '#000000');
  rig.rimMat.emissiveIntensity = cfg.rims === 'neon' ? 0.55 : 0;
  rig.caliperMat.color.set(accentHex);

  // Swap alloy wheel design & tire style across all 4 independent assemblies!
  const wDesign: WheelDesign = cfg.wheelDesign ?? '5spoke';
  const tStyle: TireStyle = cfg.tireStyle ?? 'street';
  rig.wheelSpinGroups.forEach((spin, i) => {
    const isRight = i === 1 || i === 3;
    const isRear = i >= 2;
    const cal = populateWheelVisuals(
      spin,
      rig.wheelGroupContainers[i],
      wDesign,
      tStyle,
      rig.rimMat,
      rig.tireMat,
      rig.caliperMat,
      isRight,
      isRear
    );
    rig.caliperMeshes[i] = cal;
  });

  // Customize Headlights & DRLs
  const hlStyle: HeadlightStyle = cfg.headlightStyle ?? 'ice';
  const hlColor =
    hlStyle === 'amber' ? 0xfbbf24 :
    hlStyle === 'cyan' ? 0x38bdf8 :
    hlStyle === 'matrix' ? 0xa855f7 : 0xf0f9ff;
  rig.headlightMat.color.setHex(hlColor);
  rig.headlightMat.emissive.setHex(hlColor);
  rig.headlightMat.emissiveIntensity = 3.0;
  rig.drlMat.color.setHex(hlColor);
  rig.drlMat.emissive.setHex(hlColor);
  rig.drlMat.emissiveIntensity = 3.4;

  // Customize Taillights
  const tlStyle: TaillightStyle = cfg.taillightStyle ?? 'crimson';
  const tlColor = tlStyle === 'cyber' ? 0x38bdf8 : tlStyle === 'smoked' ? 0x7f1d1d : 0xef4444;
  rig.taillightMat.color.setHex(tlColor);
  rig.taillightMat.emissive.setHex(tlColor);
  rig.taillightMat.emissiveIntensity = tlStyle === 'smoked' ? 1.2 : 2.6;

  // Underglow LED neon kit
  rig.underglowGroup.visible = cfg.underglow;
  rig.underglowMat.color.set(accentHex);
  rig.underglowMat.emissive.set(accentHex);

  // Clear old dynamic aero groups
  rig.bodyKitGroup.clear();
  rig.spoilerGroup.clear();
  rig.decalGroup.clear();

  const carbonMat = makeKitMaterial('#16191d', 0.28, 0.58);
  const accentMat = makeKitMaterial(accentHex, 0.26, 0.58);

  // Body kit (Widebody / GT3 Aero) fitted cleanly to exact sculpted supercar dimensions!
  if (cfg.armorKit === 'kit1') {
    addBox(rig.bodyKitGroup, 2.38, 0.055, 0.58, 0, 0.2, -2.38, carbonMat);
    addBox(rig.bodyKitGroup, 2.4, 0.04, 0.12, 0, 0.21, -2.64, accentMat);
    for (const side of [-1, 1]) {
      addBox(rig.bodyKitGroup, 0.18, 0.07, 2.2, side * 1.12, 0.21, 0, carbonMat);
      addBox(rig.bodyKitGroup, 0.05, 0.04, 2.1, side * 1.2, 0.21, 0, accentMat);
      // Wide bolted arch extensions
      addBox(rig.bodyKitGroup, 0.14, 0.22, 0.92, side * 1.11, 0.62, -1.42, rig.bodyMat);
      addBox(rig.bodyKitGroup, 0.14, 0.26, 0.96, side * 1.14, 0.64, 1.42, rig.bodyMat);
    }
  } else if (cfg.armorKit === 'kit2') {
    // Full GT3 RS track aero package
    addBox(rig.bodyKitGroup, 2.46, 0.06, 0.68, 0, 0.2, -2.42, carbonMat);
    addBox(rig.bodyKitGroup, 2.48, 0.04, 0.12, 0, 0.21, -2.74, accentMat);
    for (const side of [-1, 1]) {
      addBox(rig.bodyKitGroup, 0.28, 0.045, 0.52, side * 1.12, 0.48, -2.1, accentMat, 0, 0, side * -0.2);
      addBox(rig.bodyKitGroup, 0.22, 0.07, 2.2, side * 1.14, 0.21, 0, carbonMat);
      addBox(rig.bodyKitGroup, 0.05, 0.04, 2.18, side * 1.25, 0.21, 0, accentMat);
      // Tall rear diffuser side blades
      addBox(rig.bodyKitGroup, 0.05, 0.28, 0.46, side * 1.02, 0.34, 2.34, accentMat);
    }
    // Roof aero intake fin
    addBox(rig.bodyKitGroup, 0.08, 0.18, 0.72, 0, 1.32, 0.38, accentMat);
  }

  // Spoilers (GT Wing / Ducktail)
  if (cfg.addon === 'addon1') {
    addBox(rig.spoilerGroup, 2.34, 0.065, 0.42, 0, 1.34, 2.24, carbonMat, -0.14, 0, 0);
    for (const side of [-1, 1]) {
      addBox(rig.spoilerGroup, 0.055, 0.44, 0.22, side * 0.62, 1.12, 2.18, carbonMat, 0.18, 0, 0);
      addBox(rig.spoilerGroup, 0.045, 0.24, 0.54, side * 1.17, 1.34, 2.24, accentMat);
    }
  } else if (cfg.addon === 'addon2') {
    addBox(rig.spoilerGroup, 1.96, 0.18, 0.28, 0, 0.99, 2.28, rig.bodyMat, -0.42, 0, 0);
    addBox(rig.spoilerGroup, 1.98, 0.04, 0.08, 0, 1.08, 2.36, accentMat);
  }

  // Racing Stripes / Chevron Decals
  if (cfg.decal === 'stripes') {
    for (const sx of [-0.18, 0.18]) {
      addBox(rig.decalGroup, 0.13, 0.02, 1.08, sx, 0.83, -1.52, accentMat, 0.22, 0, 0);
      addBox(rig.decalGroup, 0.13, 0.02, 1.24, sx, 1.255, 0.08, accentMat);
    }
  } else if (cfg.decal === 'chevron') {
    addBox(rig.decalGroup, 0.92, 0.022, 0.14, -0.34, 0.82, -1.56, accentMat, 0.22, 0.42, 0);
    addBox(rig.decalGroup, 0.92, 0.022, 0.14, 0.34, 0.82, -1.56, accentMat, 0.22, -0.42, 0);
  }
}

export function applyBodyKitToModel(unit: PlayerUnitType, parts: ModelParts, cfg: BodyKitConfig) {
  // Fast tailored path for the sculpted AAA mid-engine sports car!
  const carRig = parts.root.userData?.sportsCarRig as SportsCarRig | undefined;
  if (unit === 'sportscar' && carRig) {
    applySportsCarCustomization(carRig, cfg);
    return;
  }

  removeOldBodyKit(parts.root);

  const paintHex = getPaintHex(cfg);
  const finishProps = getFinishProps(cfg.finish, cfg.paint);
  const accentColor = cfg.accentColor || '#ff9933';

  // Apply custom paint & finish to main body materials
  const clonedMaterials = new Map<THREE.Material, THREE.Material>();
  const wheelSet = new Set<THREE.Object3D>(parts.wheels ?? []);

  parts.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.isBodyKit) return;
    if (!(obj.material instanceof THREE.MeshStandardMaterial)) return;

    // Handle wheels/rims independently
    if (wheelSet.has(obj)) {
      if (cfg.rims !== 'stock') {
        const rimColor =
          cfg.rims === 'gold' ? 0xd4af37 : cfg.rims === 'neon' ? new THREE.Color(accentColor).getHex() : 0x0f1215;
        const rimMat = new THREE.MeshStandardMaterial({
          color: rimColor,
          roughness: cfg.rims === 'gold' ? 0.18 : cfg.rims === 'neon' ? 0.35 : 0.72,
          metalness: cfg.rims === 'gold' ? 0.92 : cfg.rims === 'neon' ? 0.55 : 0.4,
          emissive: cfg.rims === 'neon' ? new THREE.Color(accentColor) : new THREE.Color(0x000000),
          emissiveIntensity: cfg.rims === 'neon' ? 0.45 : 0,
        });
        obj.material = rimMat;
      }
      return;
    }

    if (shouldSkipRecolor(obj.material, unit)) return;

    const orig = obj.material;
    if (!clonedMaterials.has(orig)) {
      const m = orig.clone();
      if (paintHex) {
        // Distinguish primary armor vs dark rubber/gun metal
        const lum = m.color.r * 0.299 + m.color.g * 0.587 + m.color.b * 0.114;
        const isDarkHardware = lum < 0.16 && !m.map && unit !== 'sportscar';
        if (!isDarkHardware) {
          m.map = null; // solid custom paint coat!
          m.color.set(paintHex);
          m.roughness = finishProps.roughness;
          m.metalness = finishProps.metalness;
          m.needsUpdate = true;
        }
      } else if (cfg.finish !== 'tactical') {
        m.roughness = finishProps.roughness;
        m.metalness = finishProps.metalness;
        m.needsUpdate = true;
      }
      clonedMaterials.set(orig, m);
    }
    obj.material = clonedMaterials.get(orig)!;
  });

  // Shared materials for custom 3D attachments
  const kitBodyMat = makeKitMaterial(paintHex ?? (unit === 'sportscar' ? '#1f2937' : '#4b5e36'), finishProps.roughness, finishProps.metalness);
  const darkMat = makeKitMaterial('#1e2228', 0.48, 0.65);
  const accentMat = makeKitMaterial(accentColor, 0.3, 0.55);
  const glowMat = makeGlowMaterial(accentColor);

  const kitRoot = new THREE.Group();
  kitRoot.userData.isBodyKit = true;
  parts.root.add(kitRoot);

  const turretKit = new THREE.Group();
  turretKit.userData.isBodyKit = true;
  if (parts.turret) parts.turret.add(turretKit);
  else kitRoot.add(turretKit);

  if (unit === 'tank') {
    buildTankKit(kitRoot, turretKit, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'helicopter') {
    buildHeliKit(kitRoot, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'soldier') {
    const torsoKit = new THREE.Group();
    torsoKit.userData.isBodyKit = true;
    (parts.torso ?? parts.root).add(torsoKit);
    buildSoldierKit(torsoKit, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'apc') {
    buildApcKit(kitRoot, turretKit, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'truck') {
    buildTruckKit(kitRoot, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'bike') {
    buildBikeKit(kitRoot, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'sportscar') {
    buildSportsCarKit(kitRoot, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  } else if (unit === 'boat') {
    buildBoatKit(kitRoot, cfg, kitBodyMat, darkMat, accentMat, glowMat);
  }
}
