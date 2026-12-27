export type WeaponCategory = 'ar' | 'sr' | 'smg' | 'sg' | 'rl';
export type LootRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface WeaponDef {
  slot: number; // 1..5
  id: string;
  name: string;
  category: WeaponCategory;
  rarity: LootRarity;
  magSize: number;
  defaultReserve: number;
  fireRate: number; // seconds between shots
  reloadSec: number;
  damage: number;
  pellets: number; // >1 for shotgun
  speed: number;
  spread: number;
  recoil: number;
  gravity: number;
  blastRadius: number;
  isRocket?: boolean;
  sound: 'rifle' | 'sniper' | 'smg' | 'shotgun' | 'rocket';
}

export const RARITY_COLORS: Record<LootRarity, string> = {
  common: '#cbd5e1',
  rare: '#38bdf8',
  epic: '#c084fc',
  legendary: '#facc15',
};

export const WEAPON_CATALOG: WeaponDef[] = [
  {
    slot: 1,
    id: 'ak47',
    name: 'AK-47 ASSAULT',
    category: 'ar',
    rarity: 'rare',
    magSize: 30,
    defaultReserve: 150,
    fireRate: 0.11,
    reloadSec: 1.15,
    damage: 28,
    pellets: 1,
    speed: 148,
    spread: 0.022,
    recoil: 0.65,
    gravity: 1.4,
    blastRadius: 0,
    sound: 'rifle',
  },
  {
    slot: 2,
    id: 'm24',
    name: 'M24 SNIPER',
    category: 'sr',
    rarity: 'epic',
    magSize: 8,
    defaultReserve: 40,
    fireRate: 0.72,
    reloadSec: 1.45,
    damage: 105,
    pellets: 1,
    speed: 225,
    spread: 0.003,
    recoil: 1.0,
    gravity: 0.45,
    blastRadius: 0,
    sound: 'sniper',
  },
  {
    slot: 3,
    id: 'mp5',
    name: 'MP5 SMG',
    category: 'smg',
    rarity: 'common',
    magSize: 36,
    defaultReserve: 180,
    fireRate: 0.068,
    reloadSec: 0.95,
    damage: 19,
    pellets: 1,
    speed: 132,
    spread: 0.036,
    recoil: 0.42,
    gravity: 1.6,
    blastRadius: 0,
    sound: 'smg',
  },
  {
    slot: 4,
    id: 'm870',
    name: 'M870 SHOTGUN',
    category: 'sg',
    rarity: 'epic',
    magSize: 6,
    defaultReserve: 30,
    fireRate: 0.58,
    reloadSec: 1.35,
    damage: 22,
    pellets: 6,
    speed: 118,
    spread: 0.075,
    recoil: 1.0,
    gravity: 2.0,
    blastRadius: 0,
    sound: 'shotgun',
  },
  {
    slot: 5,
    id: 'rpg7',
    name: 'RPG-7 LAUNCHER',
    category: 'rl',
    rarity: 'legendary',
    magSize: 2,
    defaultReserve: 8,
    fireRate: 1.15,
    reloadSec: 1.9,
    damage: 145,
    pellets: 1,
    speed: 98,
    spread: 0.012,
    recoil: 1.0,
    gravity: 2.4,
    blastRadius: 12,
    isRocket: true,
    sound: 'rocket',
  },
];

export function getWeaponBySlot(slot: number): WeaponDef {
  return WEAPON_CATALOG[Math.max(0, Math.min(WEAPON_CATALOG.length - 1, slot - 1))];
}
