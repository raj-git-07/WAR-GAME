export type GameMode = 'tank' | 'helicopter' | 'soldier' | 'survival' | 'campaign' | 'br' | 'tdm' | 'zombie' | 'training';
export type BattlefieldId = 'monsoon' | 'desert' | 'urban' | 'midnight';
export type PlayerUnitType = 'tank' | 'helicopter' | 'soldier' | 'apc' | 'truck' | 'bike' | 'sportscar' | 'boat';
export type EnvTime = 'day' | 'night';
export type Faction = 'ally' | 'enemy';
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type WeatherMode = 'clear' | 'rain' | 'storm' | 'fog' | 'dust';
export type DifficultyLevel = 'easy' | 'normal' | 'hard' | 'extreme';

export interface SafeZoneInfo {
  x: number;
  z: number;
  radius: number;
  targetRadius: number;
  phase: number;
  playerOutside: boolean;
}

export type VehicleKind =
  | 'tank_ally'
  | 'tank_enemy'
  | 'heli_attack'
  | 'heli_transport'
  | 'fighter_jet'
  | 'truck'
  | 'apc'
  | 'soldier_ally'
  | 'soldier_enemy';

export type CivCarKind = 'sedan' | 'taxi' | 'van' | 'bus';

export interface ChallengeItem {
  id: string;
  label: string;
  current: number;
  target: number;
  done: boolean;
}

export interface SquadMemberHud {
  idx: number;
  name: string;
  hpRatio: number;
  color: string;
}

export interface HudSnapshot {
  mode: GameMode;
  levelNumber: number;
  levelTitle: string;
  mapId: BattlefieldId;
  unitType: PlayerUnitType;
  unitName: string;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  aliveCount: number;
  speedKmh: number;
  altitude: number;
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  activeSlot: 1 | 2;
  slot2Ammo: number;
  slot2Reserve: number;
  reloading: boolean;
  reloadProgress: number; // 0..1
  w1Name: string;
  w2Name: string;
  w2Text: string;
  grenades: number;
  medkits: number;
  activeWeaponName: string;
  activeWeaponRarity: string;
  prone: boolean;
  sliding: boolean;
  swimming: boolean;
  parachuting: boolean;
  fps: number;
  weather: WeatherMode;
  graphics: GraphicsPreset;
  safeZone: SafeZoneInfo | null;
  secondaryLabel: string;
  secondaryValue: number; // 0..1
  secondaryText: string;
  score: number;
  kills: number;
  wave: number;
  heatStars: number; // 0..5 GTA-style tactical heat/wanted level
  elapsedSec: number;
  combo: number;
  compassDeg: number; // 0..360 heading
  fpsView: boolean;
  adsActive: boolean;
  crouching: boolean;
  autoShoot: boolean;
  squad: SquadMemberHud[];
  objectiveText: string;
  objectiveProgress: number; // 0..1
  nextStepText: string; // Plain-English live instruction: "STEP 1: Walk to YELLOW BRIEFCASE (45m)"
  challenges: ChallengeItem[];
  envTime: EnvTime;
  muted: boolean;
  hitmarkerAlpha: number;
  damageFlash: number;
  damageDirAngle: number | null; // radians relative to player yaw
  fuel: number;
  xp: number;
  rankTitle: string;
  boosting: boolean;
  enterPrompt: string | null;
  mpConnected: boolean;
  mpRoom: string | null;
  mpPlayerCount: number;
  mpPing: number;
  civiliansHarmed: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  yaw?: number;
  kind:
    | 'ally'
    | 'enemy_ground'
    | 'enemy_air'
    | 'jet'
    | 'objective'
    | 'pickup'
    | 'parked'
    | 'remote_ally'
    | 'remote_enemy'
    | 'intel'
    | 'informant'
    | 'civ';
}

export interface KillFeedEntry {
  text: string;
  kind: 'kill' | 'ally' | 'warn' | 'pickup' | 'chat' | 'intel';
  age: number;
}

export interface ScreenTag {
  screenX: number;
  screenY: number;
  label: string;
  hpRatio: number;
  color: string;
  sub?: string;
}

export interface MpPlayerMeta {
  id: string;
  name: string;
  team: Faction;
  unitType: PlayerUnitType;
  kills: number;
  deaths: number;
}

export interface MpStatePacket {
  id: string;
  name: string;
  team: Faction;
  unitType: PlayerUnitType;
  x: number;
  y: number;
  z: number;
  yaw: number;
  turretYaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  boosting: boolean;
}

export interface MpFirePacket {
  id: string;
  team: Faction;
  kind: 'shell' | 'rocket' | 'bullet' | 'bomb';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}
