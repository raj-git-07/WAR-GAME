import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BattlefieldId,
  ChallengeItem,
  CivCarKind,
  DifficultyLevel,
  EnvTime,
  Faction,
  GameMode,
  GraphicsPreset,
  HudSnapshot,
  KillFeedEntry,
  MinimapBlip,
  MpFirePacket,
  MpPlayerMeta,
  MpStatePacket,
  PlayerUnitType,
  SafeZoneInfo,
  ScreenTag,
  VehicleKind,
  WeatherMode,
} from '../types';
import { evaluateBotAi } from './ai';
import {
  ALL_CUSTOM_UNITS,
  applyBodyKitToModel,
  BodyKitConfig,
  BodyKitMap,
  createAllDefaultKits,
  loadBodyKits,
  saveBodyKits,
} from './bodykit';
import { SoundEngine } from './audio';
import { EffectsManager } from './effects';
import { PostFxPipeline } from './postfx';
import { SportsCarRig, WHEEL_RADIUS } from './supercar';
import { getGameViewport, toGameDelta } from './viewport';
import { CAMPAIGN_LEVELS, CampaignLevel } from './levels';
import { getWeaponBySlot, RARITY_COLORS, WEAPON_CATALOG } from './weapons';
import {
  createAirdropCrateModel,
  createApcModel,
  createAttackHeliModel,
  createCivilianCarModel,
  createDirtBikeModel,
  createFighterJetModel,
  createInformantModel,
  createIntelCaseModel,
  createParachuteModel,
  createPedestrianModel,
  createPoliceVanModel,
  createShopperModel,
  createSoldierModel,
  createSpeedboatModel,
  createSportsCarModel,
  createTankModel,
  createTrainModel,
  createTransportHeliModel,
  createTruckModel,
  ModelParts,
} from './models';
import { MultiplayerClient } from './multiplayer';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  BattlefieldWorld,
  createBattlefieldWorld,
  PLAY_BOUND,
  WATER_LEVEL,
} from './world';

interface Entity {
  id: number;
  kind: VehicleKind;
  faction: Faction;
  parts: ModelParts;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  turretYaw: number;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  speed: number;
  fireCooldown: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitHeight: number;
  dropTimer?: number;
  recoil: number;
  animPhase: number;
  isAir: boolean;
  isJet: boolean;
  scoreValue: number;
}

interface ParkedVehicle {
  id: number;
  unitType: Exclude<PlayerUnitType, 'soldier'>;
  name: string;
  parts: ModelParts;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
}

interface RemotePlayer {
  id: string;
  name: string;
  team: Faction;
  unitType: PlayerUnitType;
  parts: ModelParts;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  yaw: number;
  turretYaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  boosting: boolean;
  animPhase: number;
  lastSeen: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  faction: Faction;
  kind: 'shell' | 'rocket' | 'bullet' | 'bomb';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  blastRadius: number;
  life: number;
  gravity: number;
  trailTimer: number;
  isRemote?: boolean;
  ownerId?: string;
}

interface Pickup {
  mesh: THREE.Group;
  kind: 'health' | 'ammo';
  x: number;
  y: number;
  z: number;
  life: number;
}

interface CivCar {
  id: number;
  kind: CivCarKind;
  parts: ModelParts;
  x: number;
  y: number;
  z: number;
  laneX: number;
  dir: number; // +1 or -1 along Z
  speed: number;
  hp: number;
  radius: number;
}

interface Pedestrian {
  id: number;
  parts: ModelParts;
  x: number;
  y: number;
  z: number;
  baseX: number;
  dir: number;
  speed: number;
  hp: number;
  animPhase: number;
  isShopper?: boolean;
  pauseTimer?: number;
  minZ?: number;
  maxZ?: number;
}

interface PoliceVan {
  parts: ModelParts & { sirenRed: THREE.MeshBasicMaterial; sirenBlue: THREE.MeshBasicMaterial };
  x: number;
  y: number;
  z: number;
  dir: number;
  speed: number;
}

interface IntelProp {
  id: number;
  kind: 'intel' | 'informant';
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  stepOrder: number;
  hint: string;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot, blips: MinimapBlip[], tags: ScreenTag[], playerX: number, playerZ: number, playerYaw: number) => void;
  onKillFeed: (entry: KillFeedEntry) => void;
  onRadio: (msg: string) => void;
  onBanner: (title: string, sub: string) => void;
  onEnd: (victory: boolean, title: string, sub: string, score: number, kills: number, wave: number, best: number, hasNextLevel?: boolean) => void;
  onStateChange: (state: 'menu' | 'playing' | 'paused' | 'ended') => void;
  onMpRoomUpdate: (code: string | null, players: MpPlayerMeta[]) => void;
  onMpStatus: (msg: string) => void;
  isChatOpen: () => boolean;
  onOpenChat: () => void;
  onToggleMap: () => void;
  onToggleGuide: () => void;
}

const BEST_SCORE_KEY = 'operation_thunder_best_score_v2';
const UNLOCKED_LEVEL_KEY = 'operation_thunder_unlocked_lvl_v1';
const PLAYER_XP_KEY = 'operation_battlestorm_xp_v1';

function rankFromXp(xp: number): string {
  if (xp >= 12000) return 'COMMANDER';
  if (xp >= 7500) return 'MAJOR';
  if (xp >= 4500) return 'CAPTAIN';
  if (xp >= 2200) return 'LIEUTENANT';
  if (xp >= 900) return 'SERGEANT';
  if (xp >= 300) return 'CORPORAL';
  return 'PRIVATE';
}

export class GameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private world: BattlefieldWorld;
  private effects: EffectsManager;
  private postFx: PostFxPipeline;
  private envRT: THREE.WebGLRenderTarget;
  public audio: SoundEngine;
  public mp: MultiplayerClient;

  private state: 'menu' | 'playing' | 'paused' | 'ended' = 'menu';
  private mode: GameMode = 'tank';
  private mapId: BattlefieldId = 'monsoon';
  private envTime: EnvTime = 'day';
  private playerTeam: Faction = 'ally';
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private mpSyncTimer = 0;

  // Player state
  private playerUnitType: PlayerUnitType = 'tank';
  private playerParts: ModelParts | null = null;
  private bodyKits: BodyKitMap = loadBodyKits();
  private pX = 0;
  private pY = 3;
  private pZ = 104;
  private pVx = 0;
  private pVy = 0;
  private pVz = 0;
  private pYaw = 0;
  private pTurretYaw = 0;
  private pCamYaw = 0;
  private pCamPitch = 0.22;
  private pShoulderSide = 1; // GTA camera shoulder toggle (V)
  private pHp = 100;
  private pMaxHp = 100;
  private pArmor = 100;
  private pMaxArmor = 100;
  private pFuel = 100;
  private pXp = 0;
  private damageDirAngle: number | null = null;
  private pAmmo = 24;
  private pMaxAmmo = 24;
  private pReserveAmmo = 120;
  private activeSlot: 1 | 2 = 1;
  private slot2Ammo = 8;
  private slot2MaxAmmo = 8;
  private slot2Reserve = 32;
  private fpsView = false;
  private adsActive = false;
  private crouching = false;
  private prone = false;
  private droneMode = false;
  private dronePos = new THREE.Vector3();
  private parachuting = false;
  private parachuteMesh: THREE.Group | null = null;
  private grenades = 3;
  private medkits = 3;
  private sliding = false;
  private slideTimer = 0;
  private swimming = false;
  private stepTimer = 0;
  private activeZip: { x1: number; y1: number; z1: number; x2: number; y2: number; z2: number; t: number } | null = null;
  private weaponAmmo: number[] = WEAPON_CATALOG.map((w) => w.magSize);
  private weaponReserve: number[] = WEAPON_CATALOG.map((w) => w.defaultReserve);
  private activeWeaponSlot = 1; // 1..5
  private autoShoot = false;
  private touchFire = false;
  private mobileDirs = { up: false, down: false, left: false, right: false };
  private mobileJoy = { x: 0, y: 0 };
  private mobileSprint = false;
  private mobileAltUp = false;
  private mobileAltDown = false;
  private mobileAltFire = false;
  private isTouchDevice =
    typeof window !== 'undefined' &&
    (('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches === true);
  private lookTouchId: number | null = null;
  private lookTouchX = 0;
  private lookTouchY = 0;
  private lastTouchTime = 0;
  private graphics: GraphicsPreset = 'high';
  private weather: WeatherMode = 'clear';
  private difficulty: DifficultyLevel = 'normal';
  private fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private rainPoints: THREE.Points | null = null;
  private lightningTimer = 6;
  private zoneMesh: THREE.Mesh | null = null;
  private safeZone: SafeZoneInfo | null = null;
  private zoneTickTimer = 0;
  private thrownGrenades: { mesh: THREE.Mesh; x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number }[] = [];
  private pReloading = false;
  private pReloadTimer = 0;
  private pReloadDuration = 1.6;
  private pFireCd = 0;
  private pAltFireCd = 0;
  private pRecoil = 0;
  private pGrounded = true;
  private pAnimPhase = 0;
  private pBoosting = false;
  // Realistic Sports Car dynamics & camera modes
  private carSteerAngle = 0;
  private carWheelSpin = 0;
  private carPitch = 0;
  private carRoll = 0;
  private carSuspY = 0;
  private carSuspVel = 0;
  private carLastGroundY = 0;
  private carPrevSpeed = 0;
  private carSmokeTimer = 0;
  private carSkidTimer = 0;
  private carSpeedBlur = 0;
  private carCamMode: 'follow' | 'closeup' | 'front' | 'side' = 'follow';
  private airstrikeCharge = 1.0;
  private lastAttackerId = '';
  private lastAttackerName = 'OPFOR';

  // Combat feedback & stats
  private score = 0;
  private kills = 0;
  private wave = 1;
  private heatStars = 1;
  private modeElapsed = 0;
  private combo = 0;
  private comboTimer = 0;
  private waveKills = 0;
  private waveQuota = 6;
  private waveSpawnTimer = 0;
  private hitmarkerAlpha = 0;
  private damageFlash = 0;
  private screenShake = 0;
  private jetCooldown = 14;
  private bestScore = 0;

  // CID Campaign Level State
  private currentLevelNum = 1;
  private activeLevel: CampaignLevel | null = null;
  private unlockedLevel = 1;
  private intelCollected = 0;
  private radarsDestroyed = 0;
  private rescuedCount = 0;
  private civiliansHarmed = 0;
  private currentClueIndex = 0; // Sequential one-by-one clue tracker!
  private hiddenTargetId: number | null = null;
  private hiddenTargetDefeated = false;
  // Exact LIMITED enemy quotas to track & win cleanly (no endless respawn!)
  private tanksKilled = 0;
  private tanksGoal = 0;
  private helisKilled = 0;
  private helisGoal = 0;
  private soldiersKilled = 0;
  private soldiersGoal = 0;

  // World collections
  private entities: Entity[] = [];
  private parkedVehicles: ParkedVehicle[] = [];
  private civCars: CivCar[] = [];
  private pedestrians: Pedestrian[] = [];
  private intelProps: IntelProp[] = [];
  private remotePlayers = new Map<string, RemotePlayer>();
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private airdrops: { mesh: THREE.Group; x: number; y: number; z: number; collected: boolean }[] = [];
  private policeVans: PoliceVan[] = [];
  private armyPatrols: { parts: ModelParts; x: number; z: number; dir: number; speed: number; isApc: boolean }[] = [];
  private train: { root: THREE.Group; smokePoint: THREE.Object3D; x: number; speed: number; smokeTimer: number } | null = null;
  private nextEntityId = 1;

  // Math / geometries
  private vTmp1 = new THREE.Vector3();
  private vTmp2 = new THREE.Vector3();
  private vTmp3 = new THREE.Vector3();
  private upVec = new THREE.Vector3(0, 1, 0);
  private shellGeo = new THREE.SphereGeometry(0.32, 8, 8);
  private rocketGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.35, 6);
  private bulletGeo = new THREE.BoxGeometry(0.14, 0.14, 1.5);
  private bombGeo = new THREE.SphereGeometry(0.45, 8, 8);

  // Input state
  private keys = new Set<string>();
  private mouseDownL = false;
  private mouseDownR = false;
  private pointerLocked = false;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;

  constructor(private canvas: HTMLCanvasElement, private cb: EngineCallbacks) {
    this.rocketGeo.rotateX(Math.PI / 2);

    try {
      this.bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || '0') || 0;
      this.unlockedLevel = Math.max(1, Number(localStorage.getItem(UNLOCKED_LEVEL_KEY) || '1') || 1);
      this.pXp = Number(localStorage.getItem(PLAYER_XP_KEY) || '0') || 0;
    } catch {
      this.bestScore = 0;
      this.unlockedLevel = 1;
      this.pXp = 0;
    }

    const vp = getGameViewport();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(vp.w, vp.h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, vp.w / vp.h, 0.4, 1280);

    // PBR Image-Based Lighting (IBL) via PMREMGenerator + RoomEnvironment for metallic/gloss/chrome reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    this.textures = createProceduralTextures();
    this.audio = new SoundEngine();
    this.effects = new EffectsManager(this.scene, this.textures);
    this.world = createBattlefieldWorld(this.scene, this.textures, this.mapId, this.envTime);

    // Post-Processing Pipeline (UnrealBloomPass + Custom Tactical Grade + Vignette + Chromatic Pulse)
    this.postFx = new PostFxPipeline(this.renderer, this.scene, this.camera, vp.w, vp.h);
    this.syncVisualMood();

    this.mp = new MultiplayerClient({
      onRoomUpdate: (code, _host, players, mapId, envTime) => {
        this.cb.onMpRoomUpdate(code, players);
        if (mapId && mapId !== this.mapId && this.state === 'menu') {
          this.selectMap(mapId);
        }
        if (envTime && envTime !== this.envTime) {
          this.envTime = envTime;
          this.world.setEnvTime(this.envTime, this.scene);
        }
      },
      onRemoteState: (p) => this.handleRemoteState(p),
      onRemoteFire: (f) => this.handleRemoteFire(f),
      onPlayerLeft: (id, name) => {
        this.removeRemotePlayer(id);
        this.cb.onKillFeed({ text: `${name} left the battle`, kind: 'warn', age: 0 });
      },
      onTakeDamage: (fromId, fromName, dmg) => {
        this.lastAttackerId = fromId;
        this.lastAttackerName = fromName;
        this.damagePlayer(dmg);
      },
      onKillEvent: (killer, victim, players) => {
        this.cb.onMpRoomUpdate(this.mp.getRoomCode(), players);
        this.cb.onKillFeed({ text: `${killer} ELIMINATED ${victim}`, kind: 'kill', age: 0 });
      },
      onChat: (name, team, text) => {
        this.cb.onKillFeed({ text: `[${team === 'ally' ? 'IND' : 'OPF'}] ${name}: ${text}`, kind: 'chat', age: 0 });
      },
      onError: (msg) => this.cb.onMpStatus(msg),
      onConnectionChange: (ok) => {
        if (!ok) this.clearRemotePlayers();
      },
    });

    this.seedAmbientPlumes();
    this.spawnShowcaseEntities();
    this.bindEvents();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  getBestScore() { return this.bestScore; }
  getEnvTime() { return this.envTime; }
  getMode() { return this.mode; }
  getCurrentLevel() { return this.currentLevelNum; }
  getUnlockedLevel() { return this.unlockedLevel; }
  getTextures(): ProceduralTextures { return this.textures; }
  getPlayerUnitType(): PlayerUnitType { return this.playerUnitType; }
  getBodyKits(): BodyKitMap { return this.bodyKits; }

  setBodyKit(unit: PlayerUnitType, cfg: BodyKitConfig) {
    this.bodyKits[unit] = { ...cfg };
    saveBodyKits(this.bodyKits);
    this.refreshBodyKitsInWorld(unit);
  }

  applyStyleToAllUnits(cfg: BodyKitConfig) {
    for (const u of ALL_CUSTOM_UNITS) {
      this.bodyKits[u] = {
        ...this.bodyKits[u],
        paint: cfg.paint,
        customColor: cfg.customColor,
        accentColor: cfg.accentColor,
        finish: cfg.finish,
        underglow: cfg.underglow,
        decal: cfg.decal,
        rims: cfg.rims,
      };
    }
    saveBodyKits(this.bodyKits);
    this.refreshBodyKitsInWorld();
  }

  resetBodyKits() {
    this.bodyKits = createAllDefaultKits();
    saveBodyKits(this.bodyKits);
    this.refreshBodyKitsInWorld();
  }

  private refreshBodyKitsInWorld(onlyUnit?: PlayerUnitType) {
    if (this.playerParts && (!onlyUnit || this.playerUnitType === onlyUnit)) {
      const oldRoot = this.playerParts.root;
      const pos = oldRoot.position.clone();
      const quat = oldRoot.quaternion.clone();
      const vis = oldRoot.visible;
      this.scene.remove(oldRoot);
      this.playerParts = this.createPartsForUnit(this.playerUnitType, this.playerTeam);
      this.playerParts.root.position.copy(pos);
      this.playerParts.root.quaternion.copy(quat);
      this.playerParts.root.visible = vis;
      this.scene.add(this.playerParts.root);
      this.updateNightHeadlights();
    }
    for (const v of this.parkedVehicles) {
      if (!onlyUnit || v.unitType === onlyUnit) {
        const pos = v.parts.root.position.clone();
        const rot = v.parts.root.rotation.clone();
        this.scene.remove(v.parts.root);
        v.parts = this.createPartsForUnit(v.unitType, this.playerTeam);
        v.parts.root.position.copy(pos);
        v.parts.root.rotation.copy(rot);
        this.scene.add(v.parts.root);
      }
    }
  }

  toggleAutoShoot(): boolean { this.autoShoot = !this.autoShoot; return this.autoShoot; }
  toggleFpsView(): boolean { this.fpsView = !this.fpsView; return this.fpsView; }
  cycleCarCamera(): string {
    const order: ('follow' | 'closeup' | 'front' | 'side')[] = ['follow', 'closeup', 'front', 'side'];
    this.carCamMode = order[(order.indexOf(this.carCamMode) + 1) % order.length];
    this.cb.onKillFeed({ text: `CAMERA: ${this.carCamMode.toUpperCase()}`, kind: 'ally', age: 0 });
    return this.carCamMode;
  }
  getCarCamMode(): string { return this.carCamMode; }
  toggleCrouch() {
    if (this.playerUnitType === 'soldier' && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.sliding && Math.hypot(this.pVx, this.pVz) > 9) {
      this.sliding = true;
      this.slideTimer = 0.55;
      this.crouching = true;
      this.audio.playFootstep('dirt');
      return;
    }
    this.crouching = !this.crouching;
    if (this.crouching) this.prone = false;
  }
  toggleProne() { this.prone = !this.prone; if (this.prone) this.crouching = false; }
  useMedkit() {
    if (this.state !== 'playing' || this.medkits <= 0 || this.pHp >= this.pMaxHp) return;
    this.medkits--;
    this.pHp = Math.min(this.pMaxHp, this.pHp + 65);
    this.audio.playPickup();
    this.cb.onKillFeed({ text: `MEDKIT USED: +65 HP (${this.medkits} LEFT)`, kind: 'pickup', age: 0 });
  }
  toggleAds() { this.adsActive = !this.adsActive; }
  setTouchFire(down: boolean) { this.touchFire = down; }
  setMobileDir(dir: 'up' | 'down' | 'left' | 'right', down: boolean) { this.mobileDirs[dir] = down; }
  setMobileJoystick(x: number, y: number) {
    this.mobileJoy.x = Math.max(-1, Math.min(1, x));
    this.mobileJoy.y = Math.max(-1, Math.min(1, y));
  }
  setMobileSprint(on: boolean) { this.mobileSprint = on; }
  setMobileAlt(dir: 'up' | 'down', down: boolean) {
    if (dir === 'up') this.mobileAltUp = down;
    else this.mobileAltDown = down;
  }
  setMobileAltFire(down: boolean) { this.mobileAltFire = down; }
  addLookDelta(dx: number, dy: number) {
    if (this.state !== 'playing' || this.cb.isChatOpen()) return;
    const mapped = toGameDelta(dx, dy);
    const baseSens = this.playerUnitType === 'soldier' ? 0.0052 : 0.0044;
    const sens = this.adsActive && this.playerUnitType === 'soldier' ? baseSens * 0.48 : baseSens;
    this.pCamYaw -= mapped.dx * sens;
    this.pCamPitch = Math.max(-0.22, Math.min(0.68, this.pCamPitch + mapped.dy * sens * 0.72));
  }
  triggerAirstrikeOrZip() {
    if (this.state !== 'playing') return;
    if (!this.tryStartZipLine()) this.triggerAirstrike();
  }
  toggleDrone() {
    if (this.state !== 'playing') return;
    this.droneMode = !this.droneMode;
    if (this.droneMode) this.dronePos.set(this.pX, this.pY + 26, this.pZ);
    this.cb.onKillFeed({ text: this.droneMode ? 'RECON DRONE ONLINE' : 'RECON DRONE OFFLINE', kind: 'ally', age: 0 });
  }
  clearMobileInputs() {
    this.touchFire = false;
    this.mobileAltFire = false;
    this.mobileAltUp = false;
    this.mobileAltDown = false;
    this.mobileDirs.up = false;
    this.mobileDirs.down = false;
    this.mobileDirs.left = false;
    this.mobileDirs.right = false;
    this.mobileJoy.x = 0;
    this.mobileJoy.y = 0;
    this.lookTouchId = null;
  }

  private syncVisualMood() {
    const isNight = this.envTime === 'night';
    const isDesert = this.mapId === 'desert';
    this.scene.environmentIntensity = isNight ? 0.36 : 0.76;
    this.postFx.setMood(isNight, isDesert);
    this.effects.gpuParticles.setAmbientTheme(isNight, isDesert);
  }

  cycleGraphicsPreset(): GraphicsPreset {
    const order: GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];
    this.graphics = order[(order.indexOf(this.graphics) + 1) % order.length];
    const dpr = this.graphics === 'low' ? 0.75 : this.graphics === 'medium' ? 1.0 : this.graphics === 'high' ? 1.25 : Math.min(window.devicePixelRatio || 1, 1.8);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = this.graphics !== 'low';
    this.postFx.enabled = this.graphics !== 'low';
    const vp = getGameViewport();
    this.renderer.setSize(vp.w, vp.h);
    this.postFx.setSize(vp.w, vp.h);
    return this.graphics;
  }

  cycleWeatherMode(): WeatherMode {
    const order: WeatherMode[] = ['clear', 'rain', 'storm', 'fog', 'dust'];
    this.weather = order[(order.indexOf(this.weather) + 1) % order.length];
    this.ensureRainPoints();
    if (this.rainPoints) this.rainPoints.visible = this.weather === 'rain' || this.weather === 'storm';
    this.world.setWeather(this.weather, this.scene);
    this.cb.onKillFeed({ text: `WEATHER: ${this.weather.toUpperCase()}`, kind: 'ally', age: 0 });
    return this.weather;
  }

  cycleDifficulty(): DifficultyLevel {
    const order: DifficultyLevel[] = ['easy', 'normal', 'hard', 'extreme'];
    this.difficulty = order[(order.indexOf(this.difficulty) + 1) % order.length];
    return this.difficulty;
  }

  private ensureRainPoints() {
    if (this.rainPoints) return;
    const count = 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 120;
      pos[i * 3 + 1] = Math.random() * 55;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainPoints = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcbe4ff, size: 0.48, transparent: true, opacity: 0.65 }));
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  throwGrenade() {
    if (this.state !== 'playing' || this.grenades <= 0) return;
    this.grenades--;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.5, metalness: 0.4 })
    );
    mesh.position.set(this.pX, this.pY + 2.2, this.pZ);
    this.scene.add(mesh);
    this.thrownGrenades.push({
      mesh, x: this.pX, y: this.pY + 2.2, z: this.pZ,
      vx: dir.x * 26, vy: dir.y * 18 + 9, vz: dir.z * 26, fuse: 1.75,
    });
    this.audio.playClick();
    this.cb.onKillFeed({ text: `FRAG GRENADE THROWN (${this.grenades} LEFT)`, kind: 'ally', age: 0 });
  }

  startSpecialMode(special: 'tdm' | 'zombie' | 'training') {
    this.audio.unlock();
    this.audio.playClick();
    this.mode = special;
    this.activeLevel = null;
    this.playerTeam = 'ally';
    this.state = 'playing';
    this.clearDynamicWorld();
    this.score = 0; this.kills = 0; this.wave = 1; this.heatStars = 1;
    this.modeElapsed = 0; this.combo = 0; this.comboTimer = 0; this.airstrikeCharge = 1.0;

    this.setupPlayer('soldier', 0, 74, 0);
    this.spawnParkedVehicles();
    if (special === 'tdm') {
      for (let i = 0; i < 4; i++) this.spawnUnit('soldier_ally', 'ally', -18 + i * 12, 62);
      for (let i = 0; i < 5; i++) this.spawnUnit('soldier_enemy', 'enemy', -24 + i * 12, -32);
      this.waveQuota = 15;
      this.cb.onBanner('TEAM DEATHMATCH', '5V5 · FIRST TO 15 ELIMINATIONS');
    } else if (special === 'zombie') {
      for (let i = 0; i < 9; i++) this.spawnUnit('soldier_enemy', 'enemy', (Math.random() - 0.5) * 90, -25 - Math.random() * 55);
      this.waveQuota = 12;
      this.cb.onBanner('ZOMBIE SURVIVAL', 'SWARM INCOMING · USE SHOTGUN [4] OR SMG [3]!');
    } else {
      for (let i = 0; i < 6; i++) this.spawnUnit('soldier_enemy', 'enemy', -25 + i * 10, 22);
      this.waveQuota = 999;
      this.weaponReserve = [999, 999, 999, 999, 999];
      this.cb.onBanner('TRAINING GROUND', 'TEST ALL 5 WEAPONS [1-5] · DRONE [O] · VEHICLES [G]');
    }
    this.spawnCivilians(4, 6);
    this.cb.onStateChange('playing');
    this.requestPointerLockSafe();
  }

  startBattleRoyale() {
    this.audio.unlock();
    this.audio.playJetFlyby();
    this.mode = 'br';
    this.activeLevel = null;
    this.playerTeam = 'ally';
    this.state = 'playing';
    this.clearDynamicWorld();

    this.score = 0; this.kills = 0; this.wave = 1; this.heatStars = 1;
    this.grenades = 4; this.modeElapsed = 0; this.combo = 0; this.comboTimer = 0;
    this.airstrikeCharge = 1.0;

    // Parachute jump from overhead transport aircraft!
    this.setupPlayer('soldier', (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0);
    this.pY = 135;
    this.parachuting = true;
    if (this.parachuteMesh) this.scene.remove(this.parachuteMesh);
    this.parachuteMesh = createParachuteModel();
    this.parachuteMesh.position.set(this.pX, this.pY, this.pZ);
    this.scene.add(this.parachuteMesh);

    // Initialize shrinking Blue Safe Zone + 3D forcefield wall!
    this.safeZone = { x: (Math.random() - 0.5) * 80, z: (Math.random() - 0.5) * 80, radius: 290, targetRadius: 48, phase: 1, playerOutside: false };
    if (this.zoneMesh) this.scene.remove(this.zoneMesh);
    this.zoneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 140, 40, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    this.zoneMesh.position.set(this.safeZone.x, 55, this.safeZone.z);
    this.zoneMesh.scale.set(this.safeZone.radius, 1, this.safeZone.radius);
    this.scene.add(this.zoneMesh);

    // Spawn 12 Battle Royale AI Bots across villages, bazaar, city & highway!
    const hpMult = this.difficulty === 'easy' ? 0.75 : this.difficulty === 'hard' ? 1.3 : this.difficulty === 'extreme' ? 1.65 : 1.0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dist = 70 + Math.random() * 140;
      const bot = this.spawnUnit(i % 5 === 0 ? 'tank_enemy' : 'soldier_enemy', 'enemy', Math.cos(a) * dist, Math.sin(a) * dist);
      bot.hp = Math.round(bot.hp * hpMult);
      bot.maxHp = bot.hp;
    }

    this.spawnParkedVehicles();
    this.spawnCivilians(this.mapId === 'urban' ? 7 : 5, 8);
    this.spawnUnit('fighter_jet', 'ally', 80, 0);
    this.updateNightHeadlights();

    this.cb.onRadio('BR HQ: PARACHUTE DEPLOYED! LOOT VEHICLES & STAY INSIDE THE BLUE SAFE ZONE.');
    this.cb.onBanner('BATTLE ROYALE', 'GLIDE WITH WASD · LAND & OUTLAST 12 RIVALS');
    this.cb.onStateChange('playing');
    this.requestPointerLockSafe();
  }
  triggerJump() {
    if (this.playerUnitType === 'soldier' && this.pGrounded) { this.pVy = 11.8; this.pGrounded = false; }
  }
  triggerReload() { this.startReload(); }
  selectWeaponSlot(slot: number) {
    if (this.playerUnitType !== 'soldier') return;
    const clamped = Math.max(1, Math.min(5, slot));
    if (this.activeWeaponSlot === clamped) return;
    this.activeWeaponSlot = clamped;
    this.activeSlot = clamped === 2 ? 2 : 1;
    const def = getWeaponBySlot(clamped);
    this.pMaxAmmo = def.magSize;
    this.pAmmo = this.weaponAmmo[clamped - 1];
    this.pReserveAmmo = this.weaponReserve[clamped - 1];
    this.pReloadDuration = def.reloadSec;
    this.pReloading = false;
    this.audio.playClick();
    this.cb.onKillFeed({ text: `EQUIPPED: ${def.name} [${def.rarity.toUpperCase()}]`, kind: 'ally', age: 0 });
  }

  selectMap(mapId: BattlefieldId) {
    if (this.mapId === mapId) return;
    this.mapId = mapId;
    if (mapId === 'midnight') this.envTime = 'night';
    else if (mapId === 'monsoon' || mapId === 'urban' || mapId === 'desert') this.envTime = 'day';
    this.rebuildWorld();
    if (this.state === 'menu') this.spawnShowcaseEntities();
    this.audio.playClick();
  }

  private rebuildWorld() {
    this.world.dispose(this.scene);
    this.world = createBattlefieldWorld(this.scene, this.textures, this.mapId, this.envTime);
    this.syncVisualMood();
  }

  toggleEnvTime(): EnvTime {
    this.envTime = this.envTime === 'day' ? 'night' : 'day';
    this.world.setEnvTime(this.envTime, this.scene);
    this.syncVisualMood();
    this.updateNightHeadlights();
    this.audio.playClick();
    return this.envTime;
  }

  private updateNightHeadlights() {
    const intensity = this.envTime === 'night' ? 2.8 : 0;
    if (this.playerParts?.headLight) this.playerParts.headLight.intensity = intensity;
    // Keep AI/parked vehicle PointLights off for silky 60 FPS! (emissive headlight lenses stay lit)
    this.entities.forEach((e) => { if (e.parts.headLight) e.parts.headLight.intensity = 0; });
    this.parkedVehicles.forEach((v) => { if (v.parts.headLight) v.parts.headLight.intensity = 0; });
  }

  private seedAmbientPlumes() {
    if (this.mapId === 'urban') {
      this.effects.addAmbientFirePlume(-24, this.world.getHeight(-24, -46) + 1.5, -46);
      this.effects.addAmbientFirePlume(28, this.world.getHeight(28, 38) + 1.5, 38);
    } else {
      this.effects.addAmbientFirePlume(-52, this.world.getHeight(-52, -36) + 1.2, -36);
      this.effects.addAmbientFirePlume(56, this.world.getHeight(56, 36) + 1.2, 36);
      this.effects.addAmbientFirePlume(-16, this.world.getHeight(-16, -98) + 0.8, -98);
    }
  }

  private clearDynamicWorld() {
    this.entities.forEach((e) => this.scene.remove(e.parts.root));
    this.parkedVehicles.forEach((v) => this.scene.remove(v.parts.root));
    this.civCars.forEach((c) => this.scene.remove(c.parts.root));
    this.pedestrians.forEach((p) => this.scene.remove(p.parts.root));
    this.intelProps.forEach((ip) => this.scene.remove(ip.mesh));
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.pickups.forEach((pk) => this.scene.remove(pk.mesh));
    this.airdrops.forEach((ad) => this.scene.remove(ad.mesh));
    this.policeVans.forEach((pv) => this.scene.remove(pv.parts.root));
    this.armyPatrols.forEach((ap) => this.scene.remove(ap.parts.root));
    if (this.train) { this.scene.remove(this.train.root); this.train = null; }
    this.thrownGrenades.forEach((gr) => this.scene.remove(gr.mesh));
    if (this.parachuteMesh) { this.scene.remove(this.parachuteMesh); this.parachuteMesh = null; }
    if (this.zoneMesh) { this.scene.remove(this.zoneMesh); this.zoneMesh = null; }
    this.parachuting = false;
    this.safeZone = null;
    this.thrownGrenades = [];
    this.entities = [];
    this.parkedVehicles = [];
    this.civCars = [];
    this.pedestrians = [];
    this.intelProps = [];
    this.projectiles = [];
    this.pickups = [];
    this.airdrops = [];
    this.policeVans = [];
    this.armyPatrols = [];
    if (this.playerParts) {
      this.scene.remove(this.playerParts.root);
      this.playerParts = null;
    }
    this.effects.clear();
    this.seedAmbientPlumes();
    this.world.destructibles.forEach((d) => {
      d.destroyed = false;
      d.hp = d.maxHp;
      d.mesh.visible = true;
    });
  }

  private clearRemotePlayers() {
    this.remotePlayers.forEach((rp) => this.scene.remove(rp.parts.root));
    this.remotePlayers.clear();
  }

  private removeRemotePlayer(id: string) {
    const rp = this.remotePlayers.get(id);
    if (rp) {
      this.scene.remove(rp.parts.root);
      this.remotePlayers.delete(id);
    }
  }

  private spawnShowcaseEntities() {
    this.clearDynamicWorld();
    this.spawnUnit('tank_ally', 'ally', -14, 62);
    this.spawnUnit('tank_ally', 'ally', 16, 70);
    this.spawnUnit('tank_enemy', 'enemy', -12, -48);
    this.spawnUnit('tank_enemy', 'enemy', 14, -56);
    this.spawnUnit('apc', 'enemy', -32, -24);
    this.spawnUnit('truck', 'enemy', 20, -78);
    this.spawnUnit('truck', 'ally', -22, 98);
    this.spawnUnit('heli_attack', 'ally', 18, 42);
    this.spawnUnit('heli_attack', 'enemy', -22, -32);
    this.spawnUnit('heli_transport', 'enemy', 44, -60);
    this.spawnUnit('fighter_jet', 'ally', 0, 20);
    this.spawnUnit('fighter_jet', 'enemy', 0, -40);
    this.spawnUnit('soldier_ally', 'ally', -6, 76);
    this.spawnUnit('soldier_enemy', 'enemy', 8, -32);
    this.spawnCivilians(5, 8);
  }

  private spawnCivilians(carCount: number, pedCount: number) {
    const carKinds: CivCarKind[] = ['sedan', 'taxi', 'van', 'bus'];
    const lanes = this.mapId === 'urban' ? [-95.5, -88.5, -3.5, 3.5, 88.5, 95.5] : [-3.5, 3.5];
    for (let i = 0; i < carCount; i++) {
      const laneX = lanes[i % lanes.length];
      const dir = laneX > 0 && laneX !== 88.5 ? -1 : 1;
      const z = -125 + (i * 250) / Math.max(1, carCount);
      const kind = carKinds[i % carKinds.length];
      const parts = createCivilianCarModel(kind, i);
      const y = this.world.getHeight(laneX, z);
      parts.root.position.set(laneX, y, z);
      parts.root.rotation.y = dir > 0 ? Math.PI : 0;
      this.scene.add(parts.root);
      this.civCars.push({ id: this.nextEntityId++, kind, parts, x: laneX, y, z, laneX, dir, speed: kind === 'bus' ? 9 : 13 + (i % 3) * 2, hp: 55, radius: kind === 'bus' ? 3.5 : 2.3 });
    }

    const walkXSpots = this.mapId === 'urban' ? [-11, 11, -81, 81] : [-10.5, 10.5];
    for (let i = 0; i < pedCount; i++) {
      const baseX = walkXSpots[i % walkXSpots.length] + (Math.random() - 0.5) * 1.8;
      const z = -120 + Math.random() * 240;
      const parts = createPedestrianModel(i);
      const y = this.world.getHeight(baseX, z);
      const dir = i % 2 === 0 ? 1 : -1;
      parts.root.position.set(baseX, y, z);
      parts.root.rotation.y = dir > 0 ? Math.PI : 0;
      this.scene.add(parts.root);
      this.pedestrians.push({ id: this.nextEntityId++, parts, x: baseX, y, z, baseX, dir, speed: 2.2 + Math.random() * 1.3, hp: 20, animPhase: Math.random() * Math.PI * 2 });
    }

    // Spawn bustling shoppers carrying colorful bags in East Bazaar!
    if (this.mapId !== 'urban') {
      for (let i = 0; i < 8; i++) {
        const sx = i % 2 === 0 ? 116 + Math.random() * 2 : 136 - Math.random() * 2;
        const sz = -82 + i * 4.5;
        const sp = createShopperModel(i + 2);
        const sy = this.world.getHeight(sx, sz);
        sp.root.position.set(sx, sy, sz);
        this.scene.add(sp.root);
        this.pedestrians.push({
          id: this.nextEntityId++, parts: sp, x: sx, y: sy, z: sz, baseX: sx,
          dir: i % 2 === 0 ? 1 : -1, speed: 1.8 + Math.random() * 0.9, hp: 20,
          animPhase: Math.random() * 6, isShopper: true, pauseTimer: Math.random() * 2,
          minZ: -86, maxZ: -44,
        });
      }
    }

    // Spawn Police Patrol Vans with flashing red/blue lights!
    for (let i = 0; i < 2; i++) {
      const pvParts = createPoliceVanModel();
      const px = i === 0 ? 3.5 : -3.5;
      const pz = i === 0 ? 120 : -110;
      const py = this.world.getHeight(px, pz);
      pvParts.root.position.set(px, py, pz);
      this.scene.add(pvParts.root);
      this.policeVans.push({ parts: pvParts, x: px, y: py, z: pz, dir: i === 0 ? -1 : 1, speed: 16 });
    }

    // Spawn Moving Army Patrol Convoys (trucks & APCs patrolling roads!)
    const patrolDefs = [
      { x: this.mapId === 'urban' ? -92 : -126, z: -130, dir: 1, isApc: true },
      { x: this.mapId === 'urban' ? 92 : 126, z: 120, dir: -1, isApc: false },
    ];
    for (const pd of patrolDefs) {
      const pModel = pd.isApc ? createApcModel('ally', this.textures) : createTruckModel('ally', this.textures);
      pModel.root.position.set(pd.x, this.world.getHeight(pd.x, pd.z), pd.z);
      this.scene.add(pModel.root);
      this.armyPatrols.push({ parts: pModel, x: pd.x, z: pd.z, dir: pd.dir, speed: 12, isApc: pd.isApc });
    }

    // Spawn Moving Diesel Train + 4 Coaches on the East-West Railway Line!
    if (!this.train) {
      const tr = createTrainModel();
      tr.root.position.set(-280, 3.0, this.world.railwayZ);
      this.scene.add(tr.root);
      this.train = { root: tr.root, smokePoint: tr.smokePoint, x: -280, speed: 34, smokeTimer: 0 };
    }
  }

  private spawnIntelProps(intelCount: number, rescueCount: number) {
    // SEQUENTIAL CID CLUE CHAIN — only ONE active clue beacon glows at a time!
    const clueChain: { kind: 'intel' | 'informant'; x: number; z: number; hint: string }[] = [
      { kind: 'intel', x: -18, z: 32, hint: 'CHECKPOST CLUE: Encrypted radio near bridge!' },
      { kind: 'intel', x: 122, z: -60, hint: 'BAZAAR CLUE: Search the East Market shops!' },
      { kind: 'informant', x: -126, z: 76, hint: 'VILLAGE LEAD: Rescue the Informant in West Village gully!' },
      { kind: 'intel', x: 32, z: -96, hint: 'FINAL CLUE: Grab the suspect dossier!' },
    ];
    const total = Math.min(clueChain.length, intelCount + rescueCount);
    this.currentClueIndex = 0;
    this.hiddenTargetId = null;
    this.hiddenTargetDefeated = false;

    for (let i = 0; i < total; i++) {
      const def = clueChain[i];
      const mesh = def.kind === 'intel' ? createIntelCaseModel() : createInformantModel();
      const y = this.world.getHeight(def.x, def.z) + (def.kind === 'intel' ? 1.4 : 0);
      mesh.position.set(def.x, y, def.z);
      mesh.visible = i === 0; // Only Clue #1 is visible initially — follow one by one!
      this.scene.add(mesh);
      this.intelProps.push({
        id: this.nextEntityId++,
        kind: def.kind,
        mesh,
        x: def.x,
        y,
        z: def.z,
        collected: false,
        stepOrder: i,
        hint: def.hint,
      });
    }
  }

  private spawnHiddenTarget() {
    // Spawn the HIDDEN MASTERMIND / SUSPECT tucked behind village/bunker cover!
    const spots: [number, number][] = [
      [-142, 62], [104, -84], [-48, -32], [52, -48],
    ];
    const [tx, tz] = spots[(this.currentLevelNum - 1) % spots.length];
    const boss = this.spawnUnit('soldier_enemy', 'enemy', tx, tz);
    boss.hp = 140 + this.currentLevelNum * 30;
    boss.maxHp = boss.hp;
    boss.scoreValue = 800;
    boss.parts.root.scale.setScalar(1.52); // slightly larger imposing commander silhouette
    this.hiddenTargetId = boss.id;
    this.cb.onBanner('HIDDEN TARGET REVEALED!', 'FOLLOW THE RED [▼ SUSPECT] MARKER & TAKE HIM DOWN!');
    this.cb.onRadio('CID HQ: CLUES MATCH! MASTERMIND IS HIDING BEHIND COVER — ELIMINATE HIM!');
  }

  startCampaignLevel(levelNum: number) {
    const lvl = CAMPAIGN_LEVELS.find((l) => l.number === levelNum) || CAMPAIGN_LEVELS[0];
    this.audio.unlock();
    this.audio.playClick();
    this.mode = 'campaign';
    this.activeLevel = lvl;
    this.currentLevelNum = lvl.number;
    this.playerTeam = 'ally';

    if (lvl.mapId !== this.mapId || lvl.envTime !== this.envTime) {
      this.mapId = lvl.mapId;
      this.envTime = lvl.envTime;
      this.rebuildWorld();
    }

    this.state = 'playing';
    this.clearDynamicWorld();
    this.score = 0;
    this.kills = 0;
    this.wave = lvl.number;
    this.heatStars = Math.min(5, lvl.number);
    this.waveKills = 0;
    this.modeElapsed = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.intelCollected = 0;
    this.radarsDestroyed = 0;
    this.rescuedCount = 0;
    this.civiliansHarmed = 0;
    this.tanksKilled = 0; this.helisKilled = 0; this.soldiersKilled = 0;
    this.tanksGoal = lvl.enemyTanks;
    this.helisGoal = lvl.enemyHelis;
    this.soldiersGoal = lvl.enemySoldiers;
    this.airstrikeCharge = 1.0;

    this.setupPlayer(lvl.startUnit, 0, lvl.startUnit === 'helicopter' ? 108 : 88, 0);
    this.spawnParkedVehicles();
    this.spawnAlliedSupport(lvl.startUnit);
    this.spawnCivilians(lvl.civilianCars, lvl.pedestrians);
    this.spawnIntelProps(lvl.intelTarget, lvl.rescueTarget);

    // Spawn level-specific enemies
    const r = (minZ = -136, maxZ = -28): [number, number] => [(Math.random() - 0.5) * 140, minZ + Math.random() * (maxZ - minZ)];
    for (let i = 0; i < lvl.enemySoldiers; i++) this.spawnUnit('soldier_enemy', 'enemy', ...r(-112, -20));
    for (let i = 0; i < lvl.enemyTanks; i++) this.spawnUnit('tank_enemy', 'enemy', ...r(-134, -44));
    for (let i = 0; i < lvl.enemyApcs; i++) this.spawnUnit('apc', 'enemy', ...r(-126, -38));
    for (let i = 0; i < lvl.enemyTrucks; i++) this.spawnUnit('truck', 'enemy', ...r(-118, -32));
    for (let i = 0; i < lvl.enemyHelis; i++) this.spawnUnit('heli_attack', 'enemy', ...r(-132, -55));
    this.spawnUnit('fighter_jet', 'ally', 80, 0);
    this.spawnUnit('fighter_jet', 'enemy', -90, -20);
    this.updateNightHeadlights();

    this.cb.onRadio(`CID HQ: ${lvl.briefing}`);
    this.cb.onBanner(`LEVEL 0${lvl.number}: ${lvl.title}`, lvl.codename);
    this.cb.onStateChange('playing');
    this.requestPointerLockSafe();
  }

  private spawnParkedVehicles() {
    // GTA-style drivable/flyable vehicles parked ready to hijack with [G]!
    // Dedicated Helipad (28, 86), Tank Bay (-26, 86), & Vehicle Motor Pool right beside spawn!
    const spots: { type: Exclude<PlayerUnitType, 'soldier'>; x: number; z: number; yaw: number }[] = [
      { type: 'helicopter', x: 28, z: 86, yaw: 0 },
      { type: 'tank', x: -26, z: 86, yaw: 0 },
      { type: 'apc', x: 14, z: 68, yaw: 0 },
      { type: 'truck', x: -14, z: 68, yaw: 0 },
      { type: 'sportscar', x: 10, z: 54, yaw: 0 },
      { type: 'bike', x: -10, z: 54, yaw: 0.15 },
      { type: 'boat', x: -28, z: -2, yaw: Math.PI / 2 },
      { type: 'helicopter', x: 28, z: 122, yaw: 0 },
      { type: 'tank', x: 16, z: 36, yaw: 0.1 },
      { type: 'apc', x: -20, z: -48, yaw: Math.PI },
      { type: 'sportscar', x: 122, z: -56, yaw: 0.3 },
      { type: 'bike', x: -118, z: 62, yaw: 0.5 },
    ];
    spots.forEach((s) => {
      this.createParkedVehicle(s.type, s.x, s.z, s.yaw);
    });
    // Spawn iconic red-smoke supply airdrop (like reference screenshot 3!)
    const adX = 36, adZ = -26;
    const adMesh = createAirdropCrateModel();
    const adY = this.world.getHeight(adX, adZ);
    adMesh.position.set(adX, adY, adZ);
    this.scene.add(adMesh);
    this.airdrops.push({ mesh: adMesh, x: adX, y: adY, z: adZ, collected: false });
    this.effects.addRedSmokePlume(adX, adY + 2.8, adZ);
  }

  private createParkedVehicle(type: Exclude<PlayerUnitType, 'soldier'>, x: number, z: number, yaw: number, hp?: number) {
    const parts = this.createPartsForUnit(type, this.playerTeam);
    const y = this.world.getHeight(x, z);
    parts.root.position.set(x, y, z);
    parts.root.rotation.set(0, yaw, 0);
    this.scene.add(parts.root);
    const maxHp = this.getMaxHpForUnit(type);
    this.parkedVehicles.push({
      id: this.nextEntityId++,
      unitType: type,
      name: this.getUnitDisplayName(type),
      parts,
      x,
      y,
      z,
      yaw,
      hp: hp ?? maxHp,
      maxHp,
    });
  }

  private createPartsForUnit(unit: PlayerUnitType, faction: Faction): ModelParts {
    let parts: ModelParts;
    if (unit === 'tank') parts = createTankModel(faction, this.textures);
    else if (unit === 'helicopter') parts = createAttackHeliModel(faction, this.textures);
    else if (unit === 'apc') parts = createApcModel(faction, this.textures);
    else if (unit === 'truck') parts = createTruckModel(faction, this.textures);
    else if (unit === 'bike') parts = createDirtBikeModel(faction);
    else if (unit === 'sportscar') parts = createSportsCarModel(faction);
    else if (unit === 'boat') parts = createSpeedboatModel(faction);
    else parts = createSoldierModel(faction);
    if (faction === this.playerTeam) {
      applyBodyKitToModel(unit, parts, this.bodyKits[unit]);
    }
    return parts;
  }

  private getMaxHpForUnit(u: PlayerUnitType): number {
    if (u === 'tank') return 260;
    if (u === 'apc') return 200;
    if (u === 'helicopter') return 195;
    if (u === 'truck') return 155;
    if (u === 'sportscar') return 150;
    if (u === 'boat') return 160;
    if (u === 'bike') return 130;
    return 140;
  }

  private getUnitDisplayName(u: PlayerUnitType): string {
    if (u === 'tank') return 'ARJUN-X MBT';
    if (u === 'helicopter') return 'VAJRA-H GUNSHIP';
    if (u === 'apc') return 'ABHAY 8X8 APC';
    if (u === 'truck') return 'SHAKTI 6X6 TRUCK';
    if (u === 'sportscar') return 'VORTEX GT SUPERCAR';
    if (u === 'boat') return 'PATROL SPEEDBOAT';
    if (u === 'bike') return 'THUNDER DIRT BIKE';
    return 'COMMANDO ASSAULT';
  }

  startGame(mode: GameMode, mapId: BattlefieldId = this.mapId, team: Faction = 'ally') {
    this.audio.unlock();
    this.audio.playClick();
    this.mode = mode;
    this.playerTeam = team;
    if (mapId !== this.mapId) {
      this.mapId = mapId;
      this.envTime = mapId === 'midnight' ? 'night' : 'day';
      this.rebuildWorld();
    }
    this.state = 'playing';
    this.clearDynamicWorld();

    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.heatStars = 1;
    this.waveKills = 0;
    this.modeElapsed = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.hitmarkerAlpha = 0;
    this.damageFlash = 0;
    this.screenShake = 0;
    this.airstrikeCharge = 1.0;
    this.waveSpawnTimer = 2.0;
    this.tanksKilled = 0; this.helisKilled = 0; this.soldiersKilled = 0;
    this.tanksGoal = 0; this.helisGoal = 0; this.soldiersGoal = 0;

    const spawnZ = this.playerTeam === 'ally' ? 96 : -96;
    const spawnYaw = this.playerTeam === 'ally' ? 0 : Math.PI;

    if (mode === 'tank') {
      this.setupPlayer('tank', 0, spawnZ, spawnYaw);
      this.tanksGoal = 3; this.helisGoal = 1; this.soldiersGoal = 3;
      this.waveQuota = this.tanksGoal + this.helisGoal + this.soldiersGoal;
      this.spawnAlliedSupport('tank');
      this.spawnLimitedRoster(this.tanksGoal, this.helisGoal, this.soldiersGoal);
      this.cb.onBanner('TANK BATTLE', `DESTROY ${this.tanksGoal} TANKS · ${this.helisGoal} HELI · ${this.soldiersGoal} SOLDIERS TO WIN!`);
    } else if (mode === 'helicopter') {
      this.setupPlayer('helicopter', 24, spawnZ + (this.playerTeam === 'ally' ? 18 : -18), spawnYaw);
      this.tanksGoal = 2; this.helisGoal = 2; this.soldiersGoal = 3;
      this.waveQuota = this.tanksGoal + this.helisGoal + this.soldiersGoal;
      this.spawnAlliedSupport('helicopter');
      this.spawnLimitedRoster(this.tanksGoal, this.helisGoal, this.soldiersGoal);
      this.cb.onBanner('HELICOPTER COMBAT', `DESTROY ${this.helisGoal} HELIS · ${this.tanksGoal} TANKS · ${this.soldiersGoal} SOLDIERS TO WIN!`);
    } else if (mode === 'soldier') {
      this.setupPlayer('soldier', -4, spawnZ - (this.playerTeam === 'ally' ? 14 : -14), spawnYaw);
      this.tanksGoal = 1; this.helisGoal = 1; this.soldiersGoal = 5;
      this.waveQuota = this.tanksGoal + this.helisGoal + this.soldiersGoal;
      this.spawnAlliedSupport('soldier');
      this.spawnLimitedRoster(this.tanksGoal, this.helisGoal, this.soldiersGoal);
      this.cb.onBanner('SOLDIER COMBAT', `ELIMINATE ${this.soldiersGoal} SOLDIERS · ${this.tanksGoal} TANK · ${this.helisGoal} HELI TO WIN!`);
    } else {
      this.setupPlayer('tank', 0, spawnZ, spawnYaw);
      this.waveQuota = 6;
      this.spawnAlliedSupport('tank');
      this.spawnWaveEnemies(1);
      this.cb.onBanner('WAVE 01 — SURVIVAL', '1/2/3 SWITCH UNITS · G ENTER/EXIT VEHICLES');
    }

    this.spawnParkedVehicles();
    this.spawnCivilians(this.mapId === 'urban' ? 8 : 5, this.mapId === 'urban' ? 14 : 8);
    this.spawnUnit('fighter_jet', 'ally', 80, 0);
    this.spawnUnit('fighter_jet', 'enemy', -90, -20);
    this.updateNightHeadlights();

    this.cb.onStateChange('playing');
    this.requestPointerLockSafe();
  }

  switchSurvivalUnit(unit: PlayerUnitType) {
    if (this.state !== 'playing' || this.mode !== 'survival') return;
    if (unit === this.playerUnitType) return;
    this.audio.playClick();
    const keepHpRatio = Math.max(0.35, this.pHp / this.pMaxHp);
    this.setupPlayer(unit, this.pX, this.pZ, this.pYaw);
    this.pHp = Math.round(this.pMaxHp * keepHpRatio);
    this.effects.spawnImpact(this.pX, this.pY + 1.5, this.pZ, false);
    this.cb.onKillFeed({ text: `DEPLOYED: ${this.getUnitDisplayName(unit)}`, kind: 'ally', age: 0 });
  }

  private setupPlayer(unit: PlayerUnitType, x?: number, z?: number, yaw = 0, customHp?: number) {
    if (this.playerParts) this.scene.remove(this.playerParts.root);
    this.playerUnitType = unit;
    this.playerParts = this.createPartsForUnit(unit, this.playerTeam);
    this.pVx = 0; this.pVy = 0; this.pVz = 0;
    this.pReloading = false; this.pReloadTimer = 0;
    this.pFireCd = 0; this.pAltFireCd = 0; this.pRecoil = 0; this.pBoosting = false;

    this.pX = x ?? 0;
    this.pZ = z ?? 96;
    const gY = this.world.getHeight(this.pX, this.pZ);
    if (unit === 'helicopter' && this.mode === 'helicopter') {
      this.pY = Math.max(gY + 18, 22);
    } else if (unit === 'helicopter') {
      // Entering a parked helicopter starts safely landed on the pad — press E to lift off!
      this.pY = gY + 0.25;
    } else {
      this.pY = gY;
    }
    this.pMaxHp = this.getMaxHpForUnit(unit);
    this.pHp = customHp ?? this.pMaxHp;
    this.pArmor = this.pMaxArmor;

    if (unit === 'tank') { this.pMaxAmmo = 24; this.pReserveAmmo = 72; this.pReloadDuration = 1.8; }
    else if (unit === 'apc') { this.pMaxAmmo = 40; this.pReserveAmmo = 120; this.pReloadDuration = 1.4; }
    else if (unit === 'helicopter') { this.pMaxAmmo = 18; this.pReserveAmmo = 54; this.pReloadDuration = 2.0; }
    else if (unit === 'truck' || unit === 'bike') { this.pMaxAmmo = 0; this.pReserveAmmo = 0; this.pReloadDuration = 1.0; }
    else { this.pMaxAmmo = 30; this.pReserveAmmo = 120; this.pReloadDuration = 1.1; this.slot2Ammo = 8; this.slot2Reserve = 32; this.activeSlot = 1; }
    this.pAmmo = this.pMaxAmmo;

    this.pYaw = yaw; this.pTurretYaw = yaw; this.pCamYaw = yaw;
    this.pCamPitch = unit === 'helicopter' ? 0.16 : unit === 'soldier' ? 0.14 : 0.24;
    this.playerParts.root.position.set(this.pX, this.pY, this.pZ);
    this.playerParts.root.rotation.set(0, this.pYaw, 0);
    this.scene.add(this.playerParts.root);
    this.updateNightHeadlights();
  }

  private tryEnterOrExitVehicle() {
    if (this.state !== 'playing') return;
    if (this.playerUnitType !== 'soldier') {
      // Exit current vehicle GTA-style! Gently set helicopter onto the ground when exiting so you can re-enter it easily.
      const oldType = this.playerUnitType;
      const oldX = this.pX;
      const oldZ = this.pZ;
      const oldYaw = this.pYaw;
      const oldHp = this.pHp;
      this.createParkedVehicle(oldType, oldX, oldZ, oldYaw, oldHp);
      const exitX = oldX + Math.cos(oldYaw) * 5.0;
      const exitZ = oldZ - Math.sin(oldYaw) * 5.0;
      this.setupPlayer('soldier', exitX, exitZ, oldYaw);
      // Sync active soldier weapon ammo right away!
      const def = getWeaponBySlot(this.activeWeaponSlot);
      this.pMaxAmmo = def.magSize;
      this.pAmmo = this.weaponAmmo[this.activeWeaponSlot - 1];
      this.pReserveAmmo = this.weaponReserve[this.activeWeaponSlot - 1];
      this.audio.playClick();
      this.cb.onKillFeed({ text: oldType === 'helicopter' ? 'HELICOPTER LANDED · EXITED ON FOOT' : `EXITED ${this.getUnitDisplayName(oldType)}`, kind: 'ally', age: 0 });
      return;
    }

    // Find nearest parked vehicle within 14m (effortless entry!)
    let best: ParkedVehicle | null = null;
    let bestDist = 14.0;
    for (const v of this.parkedVehicles) {
      const d = Math.hypot(v.x - this.pX, v.z - this.pZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    if (!best) return;
    const idx = this.parkedVehicles.indexOf(best);
    if (idx !== -1) this.parkedVehicles.splice(idx, 1);
    this.scene.remove(best.parts.root);
    this.setupPlayer(best.unitType, best.x, best.z, best.yaw, best.hp);
    this.audio.playPickup();
    this.cb.onKillFeed({ text: `ENTERED ${best.name}`, kind: 'ally', age: 0 });
  }

  private tryStartZipLine(): boolean {
    if (this.playerUnitType !== 'soldier' || this.activeZip) return false;
    for (const zl of this.world.zipLines) {
      if (Math.hypot(this.pX - zl.x1, this.pZ - zl.z1) < 9.5) {
        this.activeZip = { ...zl, t: 0 };
        this.cb.onKillFeed({ text: 'ZIP-LINE ENGAGED!', kind: 'ally', age: 0 });
        return true;
      }
      if (Math.hypot(this.pX - zl.x2, this.pZ - zl.z2) < 9.5) {
        this.activeZip = { x1: zl.x2, y1: zl.y2, z1: zl.z2, x2: zl.x1, y2: zl.y1, z2: zl.z1, t: 0 };
        this.cb.onKillFeed({ text: 'ZIP-LINE ENGAGED!', kind: 'ally', age: 0 });
        return true;
      }
    }
    return false;
  }

  private fireSoldierCatalogWeapon() {
    const def = getWeaponBySlot(this.activeWeaponSlot);
    const idx = this.activeWeaponSlot - 1;
    if (this.weaponAmmo[idx] <= 0) { this.startReload(); return; }
    this.weaponAmmo[idx]--;
    this.pAmmo = this.weaponAmmo[idx];
    this.pFireCd = def.fireRate;
    this.pRecoil = def.recoil;
    this.screenShake = Math.max(this.screenShake, def.recoil * 0.25);

    if (def.sound === 'sniper') this.audio.playCannon(0.5);
    else if (def.sound === 'shotgun') this.audio.playShotgun();
    else if (def.sound === 'rocket') this.audio.playRocket(0.8);
    else this.audio.playRifle(def.sound === 'smg' ? 0.36 : 0.52, def.sound === 'smg' ? 1.25 : 1.0);

    const aimPt = this.getAimPoint();
    const muzzle = this.vTmp2.set(this.pX, this.pY + 2.2, this.pZ);
    if (this.playerParts?.muzzlePoint) this.playerParts.muzzlePoint.getWorldPosition(muzzle);
    const baseDir = this.vTmp3.copy(aimPt).sub(muzzle).normalize();
    this.effects.spawnMuzzleFlash(muzzle, baseDir, def.isRocket ? 2.2 : 1.0);

    for (let p = 0; p < def.pellets; p++) {
      const sp = def.spread * (this.adsActive ? 0.35 : 1.0);
      const dx = baseDir.x + (Math.random() - 0.5) * sp;
      const dy = baseDir.y + (Math.random() - 0.5) * sp;
      const dz = baseDir.z + (Math.random() - 0.5) * sp;
      this.spawnProjectile(
        this.playerTeam, def.isRocket ? 'rocket' : 'bullet',
        muzzle.x, muzzle.y, muzzle.z, dx * def.speed, dy * def.speed, dz * def.speed,
        def.damage, def.blastRadius, def.gravity
      );
    }
    if (this.weaponAmmo[idx] === 0) this.startReload();
  }

  private getNearestEnterPrompt(): string | null {
    if (this.playerUnitType !== 'soldier') {
      if (this.playerUnitType === 'helicopter') {
        const agl = Math.round(Math.max(0, this.pY - this.world.getHeight(this.pX, this.pZ)));
        return agl <= 2
          ? `<b>G</b> EXIT HELI (LANDED) · <b>E</b> TAKE OFF`
          : `<b>Q/C</b> LAND · <b>E</b> CLIMB · <b>G</b> LAND &amp; EXIT`;
      }
      return `<b>G</b> EXIT ${this.getUnitDisplayName(this.playerUnitType)}`;
    }
    let best: ParkedVehicle | null = null;
    let bestDist = 14.0;
    for (const v of this.parkedVehicles) {
      const d = Math.hypot(v.x - this.pX, v.z - this.pZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best ? `<b>G</b> ENTER ${best.name} (CLICK OR PRESS G)` : null;
  }

  public triggerVehicleToggle() {
    this.tryEnterOrExitVehicle();
  }

  private spawnLimitedRoster(tanks: number, helis: number, soldiers: number) {
    const pickSpot = (minZ: number, maxZ: number): [number, number] => [
      (Math.random() - 0.5) * 140,
      minZ + Math.random() * (maxZ - minZ),
    ];
    for (let i = 0; i < tanks; i++) this.spawnUnit('tank_enemy', 'enemy', ...pickSpot(-132, -40));
    for (let i = 0; i < helis; i++) this.spawnUnit('heli_attack', 'enemy', ...pickSpot(-128, -50));
    for (let i = 0; i < soldiers; i++) this.spawnUnit('soldier_enemy', 'enemy', ...pickSpot(-108, -22));
  }

  private spawnAlliedSupport(unit: PlayerUnitType) {
    // Dedicated Base Camp Guard Soldiers standing watch right around Trident Camp!
    this.spawnUnit('soldier_ally', 'ally', -8, 108);
    this.spawnUnit('soldier_ally', 'ally', 8, 108);
    this.spawnUnit('soldier_ally', 'ally', -20, 118);
    this.spawnUnit('soldier_ally', 'ally', 16, 118);
    if (unit === 'tank') {
      this.spawnUnit('tank_ally', 'ally', -18, 86);
      this.spawnUnit('apc', 'ally', 18, 88);
    } else if (unit === 'helicopter') {
      this.spawnUnit('heli_attack', 'ally', -18, 108);
      this.spawnUnit('tank_ally', 'ally', -8, 66);
    } else {
      this.spawnUnit('soldier_ally', 'ally', -10, 72);
      this.spawnUnit('soldier_ally', 'ally', 8, 70);
      this.spawnUnit('tank_ally', 'ally', 2, 62);
    }
  }

  private spawnWaveEnemies(waveNum: number) {
    const pickEnemySpawn = (minZ = -142, maxZ = -34): [number, number] => {
      for (let i = 0; i < 12; i++) {
        const x = (Math.random() - 0.5) * 180;
        const z = minZ + Math.random() * (maxZ - minZ);
        if (this.world.getHeight(x, z) > WATER_LEVEL + 1.0 && Math.hypot(x - this.pX, z - this.pZ) > 36) {
          return [x, z];
        }
      }
      return [(Math.random() - 0.5) * 90, -108];
    };
    const extra = Math.min(waveNum - 1, 5);
    if (this.mode === 'soldier') {
      for (let i = 0; i < 6 + extra; i++) {
        const [x, z] = pickEnemySpawn(-118, -24);
        this.spawnUnit('soldier_enemy', 'enemy', x, z);
      }
      this.spawnUnit('apc', 'enemy', ...pickEnemySpawn(-128, -50));
      if (this.heatStars >= 2) this.spawnUnit('tank_enemy', 'enemy', ...pickEnemySpawn(-128, -60));
    } else if (this.mode === 'helicopter') {
      for (let i = 0; i < 2 + Math.min(extra, 3); i++) {
        this.spawnUnit('heli_attack', 'enemy', ...pickEnemySpawn(-140, -35));
      }
      this.spawnUnit('heli_transport', 'enemy', -38, -110);
      for (let i = 0; i < 3 + Math.min(extra, 3); i++) {
        this.spawnUnit(i % 2 === 0 ? 'tank_enemy' : 'apc', 'enemy', ...pickEnemySpawn(-132, -30));
      }
    } else {
      for (let i = 0; i < 3 + Math.min(extra, 4); i++) {
        this.spawnUnit('tank_enemy', 'enemy', ...pickEnemySpawn(-138, -36));
      }
      for (let i = 0; i < 3; i++) {
        this.spawnUnit('soldier_enemy', 'enemy', ...pickEnemySpawn(-110, -28));
      }
      this.spawnUnit('apc', 'enemy', ...pickEnemySpawn(-118, -32));
      this.spawnUnit('truck', 'enemy', ...pickEnemySpawn(-118, -32));
      if (waveNum >= 2 || this.heatStars >= 3) this.spawnUnit('heli_attack', 'enemy', -36, -98);
    }
  }

  private spawnUnit(kind: VehicleKind, faction: Faction, x: number, z: number): Entity {
    let parts: ModelParts;
    let hp = 100, radius = 2.6, height = 3.0, speed = 10, scoreValue = 100;
    let isAir = false, isJet = false;
    let y = this.world.getHeight(x, z);
    const orbitAngle = Math.random() * Math.PI * 2;
    const orbitRadius = 115 + Math.random() * 45;
    let orbitHeight = 62;

    switch (kind) {
      case 'tank_ally': parts = createTankModel('ally', this.textures); hp = 190; radius = 3.2; height = 2.8; speed = 9.5; scoreValue = 0; break;
      case 'tank_enemy': parts = createTankModel('enemy', this.textures); hp = 135; radius = 3.2; height = 2.8; speed = 9.2; scoreValue = 250; break;
      case 'heli_attack': parts = createAttackHeliModel(faction, this.textures); hp = faction === 'ally' ? 170 : 120; radius = 4.2; height = 3.6; speed = 22; scoreValue = 350; isAir = true; y += 26; break;
      case 'heli_transport': parts = createTransportHeliModel(faction, this.textures); hp = 160; radius = 5.0; height = 4.2; speed = 16; scoreValue = 400; isAir = true; y += 30; break;
      case 'fighter_jet': parts = createFighterJetModel(faction, this.textures); hp = 180; radius = 5.2; height = 3.0; speed = 64; scoreValue = 500; isAir = true; isJet = true; orbitHeight = faction === 'ally' ? 68 : 58; y = orbitHeight; break;
      case 'truck': parts = createTruckModel(faction, this.textures); hp = 68; radius = 2.8; height = 3.0; speed = 14.5; scoreValue = 150; break;
      case 'apc': parts = createApcModel(faction, this.textures); hp = 105; radius = 3.0; height = 2.9; speed = 13.0; scoreValue = 200; break;
      case 'soldier_ally': parts = createSoldierModel('ally'); hp = 85; radius = 1.1; height = 2.4; speed = 7.5; scoreValue = 0; break;
      default: parts = createSoldierModel('enemy'); hp = 52; radius = 1.1; height = 2.4; speed = 7.2; scoreValue = 100; break;
    }

    if (this.envTime === 'night' && parts.headLight) parts.headLight.intensity = 2.6;
    parts.root.position.set(x, y, z);
    this.scene.add(parts.root);

    const ent: Entity = {
      id: this.nextEntityId++, kind, faction, parts, x, y, z, vx: 0, vy: 0, vz: 0,
      yaw: faction === 'ally' ? 0 : Math.PI, turretYaw: faction === 'ally' ? 0 : Math.PI,
      hp, maxHp: hp, radius, height, speed, fireCooldown: 1.2 + Math.random() * 1.6,
      orbitAngle, orbitRadius, orbitHeight, dropTimer: kind === 'heli_transport' ? 12 : undefined,
      recoil: 0, animPhase: Math.random() * Math.PI * 2, isAir, isJet, scoreValue,
    };
    this.entities.push(ent);
    return ent;
  }

  private handleRemoteState(p: MpStatePacket) {
    let rp = this.remotePlayers.get(p.id);
    if (!rp || rp.unitType !== p.unitType || rp.team !== p.team) {
      if (rp) this.scene.remove(rp.parts.root);
      const parts = this.createPartsForUnit(p.unitType, p.team);
      this.scene.add(parts.root);
      rp = {
        id: p.id, name: p.name, team: p.team, unitType: p.unitType, parts,
        x: p.x, y: p.y, z: p.z, targetX: p.x, targetY: p.y, targetZ: p.z,
        yaw: p.yaw, turretYaw: p.turretYaw, hp: p.hp, maxHp: p.maxHp,
        speed: p.speed, boosting: p.boosting, animPhase: 0, lastSeen: this.elapsed,
      };
      this.remotePlayers.set(p.id, rp);
    }
    rp.name = p.name;
    rp.targetX = p.x; rp.targetY = p.y; rp.targetZ = p.z;
    rp.yaw = p.yaw; rp.turretYaw = p.turretYaw;
    rp.hp = p.hp; rp.maxHp = p.maxHp;
    rp.speed = p.speed; rp.boosting = p.boosting;
    rp.lastSeen = this.elapsed;
  }

  private handleRemoteFire(f: MpFirePacket) {
    this.spawnProjectile(
      f.team, f.kind, f.x, f.y, f.z, f.vx, f.vy, f.vz,
      f.kind === 'shell' ? 60 : f.kind === 'rocket' ? 45 : 14,
      f.kind === 'shell' ? 7 : f.kind === 'rocket' ? 8 : 0,
      f.kind === 'bullet' ? 1.5 : 4.2, true, f.id
    );
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.mouseDownL = false; this.mouseDownR = false;
    this.clearMobileInputs();
    this.releasePointerLockSafe();
    this.cb.onStateChange('paused');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastTime = performance.now();
    this.cb.onStateChange('playing');
    this.requestPointerLockSafe();
  }

  returnToMenu() {
    this.state = 'menu';
    this.mouseDownL = false; this.mouseDownR = false;
    this.clearMobileInputs();
    this.releasePointerLockSafe();
    this.spawnShowcaseEntities();
    this.cb.onStateChange('menu');
  }

  private requestPointerLockSafe() {
    if (this.isTouchDevice) return;
    try {
      const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* fallback mouse works without pointer lock */ }
  }

  private releasePointerLockSafe() {
    try { if (document.pointerLockElement === this.canvas) document.exitPointerLock?.(); } catch { /* ignore */ }
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.onTouchEnd, { passive: false });
    this.canvas.addEventListener('touchcancel', this.onTouchEnd, { passive: false });
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    this.canvas.removeEventListener('touchmove', this.onTouchMove);
    this.canvas.removeEventListener('touchend', this.onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
    this.effects.gpuParticles.dispose();
    this.postFx.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
  }

  private onResize = () => {
    const vp = getGameViewport();
    this.camera.aspect = vp.w / vp.h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(vp.w, vp.h);
    this.postFx.setSize(vp.w, vp.h);
  };
  private onPointerLockChange = () => { this.pointerLocked = document.pointerLockElement === this.canvas; };
  private onContextMenu = (e: MouseEvent) => { if (this.state === 'playing') e.preventDefault(); };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.cb.isChatOpen()) return;
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) && this.state === 'playing') e.preventDefault();
    this.keys.add(code);

    if (code === 'Escape') {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
    } else if (code === 'KeyN') {
      this.toggleEnvTime();
    } else if (code === 'KeyM') {
      this.cb.onToggleMap();
    } else if (code === 'F1') {
      e.preventDefault();
      this.cb.onToggleGuide();
    } else if (code === 'KeyU') {
      this.audio.unlock();
      this.audio.toggleMute();
    } else if (this.state === 'playing') {
      if (code === 'KeyR') this.startReload();
      else if (code === 'KeyH') this.useMedkit();
      else if (code === 'KeyF') {
        if (!this.tryStartZipLine()) this.triggerAirstrike();
      }
      else if (code === 'KeyG') this.tryEnterOrExitVehicle();
      else if (code === 'KeyC') this.toggleCrouch();
      else if (code === 'KeyZ') this.toggleProne();
      else if (code === 'KeyX') this.throwGrenade();
      else if (code === 'KeyB') this.toggleFpsView();
      else if (code === 'KeyO') {
        this.droneMode = !this.droneMode;
        if (this.droneMode) this.dronePos.set(this.pX, this.pY + 26, this.pZ);
        this.cb.onKillFeed({ text: this.droneMode ? 'RECON DRONE ONLINE (WASD FLY, O EXIT)' : 'RECON DRONE OFFLINE', kind: 'ally', age: 0 });
      }
      else if (code === 'KeyQ' && this.playerUnitType === 'soldier') this.selectWeaponSlot((this.activeWeaponSlot % 5) + 1);
      else if (code === 'KeyV') {
        if (this.playerUnitType === 'sportscar') this.cycleCarCamera();
        else this.pShoulderSide *= -1;
      }
      else if (code === 'KeyT' && this.mp.getRoomCode()) {
        e.preventDefault();
        this.releasePointerLockSafe();
        this.cb.onOpenChat();
      } else if (this.mode === 'survival') {
        if (code === 'Digit1') this.switchSurvivalUnit('tank');
        if (code === 'Digit2') this.switchSurvivalUnit('helicopter');
        if (code === 'Digit3') this.switchSurvivalUnit('soldier');
      } else if (this.playerUnitType === 'soldier') {
        if (code === 'Digit1') this.selectWeaponSlot(1);
        if (code === 'Digit2') this.selectWeaponSlot(2);
        if (code === 'Digit3') this.selectWeaponSlot(3);
        if (code === 'Digit4') this.selectWeaponSlot(4);
        if (code === 'Digit5') this.selectWeaponSlot(5);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };

  private onTouchStart = (e: TouchEvent) => {
    if (this.state !== 'playing' || this.cb.isChatOpen()) return;
    e.preventDefault();
    this.audio.unlock();
    this.lastTouchTime = performance.now();
    if (this.lookTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    this.lookTouchId = t.identifier;
    this.lookTouchX = t.clientX;
    this.lookTouchY = t.clientY;
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.state !== 'playing' || this.lookTouchId === null) return;
    e.preventDefault();
    this.lastTouchTime = performance.now();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.lookTouchId) {
        const dx = t.clientX - this.lookTouchX;
        const dy = t.clientY - this.lookTouchY;
        this.lookTouchX = t.clientX;
        this.lookTouchY = t.clientY;
        this.addLookDelta(dx, dy);
        break;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.lookTouchId) {
        this.lookTouchId = null;
        break;
      }
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.state !== 'playing' || this.cb.isChatOpen()) return;
    if (performance.now() - this.lastTouchTime < 400) return;
    let dx = 0, dy = 0;
    if (this.pointerLocked) { dx = e.movementX; dy = e.movementY; }
    else {
      if (this.lastMouseX !== null && this.lastMouseY !== null) { dx = e.clientX - this.lastMouseX; dy = e.clientY - this.lastMouseY; }
      this.lastMouseX = e.clientX; this.lastMouseY = e.clientY;
    }
    const sens = this.playerUnitType === 'soldier' ? 0.0034 : 0.0028;
    this.pCamYaw -= dx * sens;
    this.pCamPitch = Math.max(-0.22, Math.min(0.68, this.pCamPitch + dy * sens * 0.72));
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.state !== 'playing' || this.cb.isChatOpen()) return;
    if (performance.now() - this.lastTouchTime < 400) return;
    if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('input') || (e.target as HTMLElement)?.closest('#mobile-controls')) return;
    this.audio.unlock();
    if (!this.pointerLocked) this.requestPointerLockSafe();
    if (e.button === 0) this.mouseDownL = true;
    if (e.button === 2) this.mouseDownR = true;
  };
  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDownL = false;
    if (e.button === 2) this.mouseDownR = false;
  };

  private startReload() {
    if (this.pReloading || this.pAmmo >= this.pMaxAmmo || this.pMaxAmmo === 0) return;
    this.pReloading = true;
    this.pReloadTimer = this.pReloadDuration;
    this.audio.playReload();
  }

  private triggerAirstrike() {
    if (this.airstrikeCharge < 1.0) return;
    this.airstrikeCharge = 0;
    this.audio.playJetFlyby();
    this.cb.onRadio('AIR-1: THUNDER STRIKE INBOUND ON TARGET COORDINATES!');
    this.cb.onKillFeed({ text: 'AIRSTRIKE INBOUND!', kind: 'ally', age: 0 });
    let tx = this.pX - Math.sin(this.pCamYaw) * 58;
    let tz = this.pZ - Math.cos(this.pCamYaw) * 58;
    let closest = Infinity;
    for (const en of this.entities) {
      if (en.faction === this.playerTeam || en.isJet) continue;
      const d = Math.hypot(en.x - tx, en.z - tz);
      if (d < closest && d < 95) { closest = d; tx = en.x; tz = en.z; }
    }
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (this.state !== 'playing') return;
        const bx = tx + (Math.random() - 0.5) * 26;
        const bz = tz + (Math.random() - 0.5) * 26;
        const by = this.world.getHeight(bx, bz) + 46;
        this.spawnProjectile(this.playerTeam, 'bomb', bx, by, bz, (Math.random() - 0.5) * 5, -24, -10, 145, 16, 18);
      }, 350 + i * 260);
    }
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.45) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
    this.world.update(dt, this.elapsed);

    if (this.state === 'menu') {
      this.updateShowcase(dt);
      this.updateCivilians(dt);
      this.effects.update(dt, this.camera.position);
      this.postFx.render(this.elapsed, 0, false);
      return;
    }

    if (this.state === 'playing') {
      this.modeElapsed += dt;
      this.updatePlayer(dt);
      this.updateWeather(dt);
      this.updateSafeZone(dt);
      this.updateGrenades(dt);
      this.updateRemotePlayers(dt);
      this.updateCivilians(dt);
      this.updateIntelProps(dt);
      this.updateEntities(dt);
      this.updateProjectiles(dt);
      this.updatePickups(dt);
      this.updateDirector(dt);
      this.effects.update(dt, this.camera.position);

      this.hitmarkerAlpha = Math.max(0, this.hitmarkerAlpha - dt * 3.8);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
      this.screenShake = Math.max(0, this.screenShake - dt * 3.2);
      this.airstrikeCharge = Math.min(1, this.airstrikeCharge + dt * 0.045);
      if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 0; }

      // Send multiplayer state at 20Hz
      if (this.mp.getRoomCode()) {
        this.mpSyncTimer -= dt;
        if (this.mpSyncTimer <= 0) {
          this.mpSyncTimer = 0.05;
          this.mp.sendState({
            unitType: this.playerUnitType,
            x: this.pX, y: this.pY, z: this.pZ,
            yaw: this.pYaw, turretYaw: this.pTurretYaw,
            hp: this.pHp, maxHp: this.pMaxHp,
            speed: Math.hypot(this.pVx, this.pVz), boosting: this.pBoosting,
          });
        }
      }

      this.hudTimer -= dt;
      if (this.hudTimer <= 0) { this.hudTimer = 0.11; this.emitHud(); }
    }

    this.updateCamera(dt);
    this.postFx.render(this.elapsed, this.damageFlash, this.pBoosting, this.carSpeedBlur);
  };

  private updateShowcase(dt: number) {
    const angle = this.elapsed * 0.14;
    this.camera.position.set(Math.sin(angle) * 98, 34 + Math.sin(this.elapsed * 0.28) * 10, Math.cos(angle) * 112 + 8);
    this.camera.lookAt(0, 5, -18);
    this.entities.forEach((e, idx) => {
      if (e.isJet) {
        e.orbitAngle += dt * 0.42;
        e.x = Math.cos(e.orbitAngle) * e.orbitRadius;
        e.z = Math.sin(e.orbitAngle) * (e.orbitRadius * 0.72);
        e.y = e.orbitHeight;
        e.parts.root.position.set(e.x, e.y, e.z);
        e.parts.root.rotation.set(0, -e.orbitAngle, 0.45);
        if (Math.random() < 0.45) this.effects.spawnTrail(e.x, e.y, e.z, 0xe8edf2, 0.85);
      } else if (e.isAir) {
        e.orbitAngle += dt * 0.28;
        e.x = Math.cos(e.orbitAngle + idx) * 62;
        e.z = Math.sin(e.orbitAngle + idx) * 58;
        e.y = this.world.getHeight(e.x, e.z) + 22 + Math.sin(this.elapsed + idx) * 3;
        e.parts.root.position.set(e.x, e.y, e.z);
        e.parts.root.rotation.set(0.14, -e.orbitAngle - idx, 0.22);
        if (e.parts.mainRotor) e.parts.mainRotor.rotation.y += dt * 26;
        if (e.parts.tailRotor) e.parts.tailRotor.rotation.x += dt * 36;
      } else {
        e.parts.root.rotation.y = e.yaw + Math.sin(this.elapsed * 0.4 + idx) * 0.1;
        if (e.parts.turret) e.parts.turret.rotation.y = Math.sin(this.elapsed * 0.55 + idx) * 0.55;
      }
    });
  }

  private resolveStaticCollisions(x: number, z: number, radius: number): [number, number] {
    let rx = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, x));
    let rz = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, z));
    for (const c of this.world.colliders) {
      const dx = rx - c.x, dz = rz - c.z;
      const px = c.halfW + radius - Math.abs(dx);
      const pz = c.halfD + radius - Math.abs(dz);
      if (px > 0 && pz > 0) {
        if (px < pz) rx += dx >= 0 ? px : -px;
        else rz += dz >= 0 ? pz : -pz;
      }
    }
    if (!this.world.isOnBridge(rx, rz) && this.world.getRawTerrainHeight(rx, rz) < WATER_LEVEL - 0.8) {
      rz += (rz >= 0 ? 1 : -1) * 1.4;
    }
    return [rx, rz];
  }

  // Segment vs static collider slab check: protects players hiding behind walls, houses, shops & bunkers!
  private isPointInsideWall(x: number, y: number, z: number, pad = 0.2): boolean {
    for (const c of this.world.colliders) {
      if (
        y >= c.baseY - 0.3 &&
        y <= c.baseY + c.height &&
        Math.abs(x - c.x) <= c.halfW + pad &&
        Math.abs(z - c.z) <= c.halfD + pad
      ) {
        return true;
      }
    }
    return false;
  }

  private hasLineOfSight(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    for (const c of this.world.colliders) {
      const minX = c.x - c.halfW;
      const maxX = c.x + c.halfW;
      const minY = c.baseY;
      const maxY = c.baseY + c.height;
      const minZ = c.z - c.halfD;
      const maxZ = c.z + c.halfD;

      let tMin = 0.0;
      let tMax = 1.0;

      if (Math.abs(dx) < 1e-6) {
        if (x1 < minX || x1 > maxX) continue;
      } else {
        let t1 = (minX - x1) / dx;
        let t2 = (maxX - x1) / dx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(dy) < 1e-6) {
        if (y1 < minY || y1 > maxY) continue;
      } else {
        let t1 = (minY - y1) / dy;
        let t2 = (maxY - y1) / dy;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(dz) < 1e-6) {
        if (z1 < minZ || z1 > maxZ) continue;
      } else {
        let t1 = (minZ - z1) / dz;
        let t2 = (maxZ - z1) / dz;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (tMin > 0.02 && tMin < 0.98) {
        return false; // Blocked by solid wall/building/bunker/barrier!
      }
    }
    return true;
  }

  private updatePlayer(dt: number) {
    if (!this.playerParts) return;
    if (this.pReloading) {
      this.pReloadTimer -= dt;
      if (this.pReloadTimer <= 0) {
        this.pReloading = false;
        if (this.playerUnitType === 'soldier') {
          const idx = this.activeWeaponSlot - 1;
          const def = getWeaponBySlot(this.activeWeaponSlot);
          const take = Math.min(def.magSize - this.weaponAmmo[idx], this.weaponReserve[idx]);
          this.weaponAmmo[idx] += take;
          this.weaponReserve[idx] = Math.max(0, this.weaponReserve[idx] - take);
          if (this.weaponAmmo[idx] === 0) this.weaponAmmo[idx] = def.magSize;
          this.pAmmo = this.weaponAmmo[idx];
          this.pReserveAmmo = this.weaponReserve[idx];
        } else {
          const take = Math.min(this.pMaxAmmo - this.pAmmo, this.pReserveAmmo);
          this.pAmmo += take; this.pReserveAmmo = Math.max(0, this.pReserveAmmo - take);
          if (this.pAmmo === 0) this.pAmmo = this.pMaxAmmo;
        }
      }
    }
    this.pFireCd = Math.max(0, this.pFireCd - dt);
    this.pAltFireCd = Math.max(0, this.pAltFireCd - dt);
    this.pRecoil = Math.max(0, this.pRecoil - dt * 4.5);

    const typing = this.cb.isChatOpen();
    const w = !typing && (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.mobileDirs.up);
    const s = !typing && (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.mobileDirs.down);
    const a = !typing && (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.mobileDirs.left);
    const d = !typing && (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.mobileDirs.right);
    const joyForward = typing ? 0 : this.mobileJoy.y;
    const joyStrafe = typing ? 0 : this.mobileJoy.x;
    const forwardAxis = Math.max(-1, Math.min(1, (w ? 1 : 0) - (s ? 1 : 0) + joyForward));
    const strafeAxis = Math.max(-1, Math.min(1, (d ? 1 : 0) - (a ? 1 : 0) + joyStrafe));
    const shift = !typing && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint);
    const space = !typing && this.keys.has('Space');
    const firePressed = !typing && (this.mouseDownL || this.touchFire);
    const altFirePressed = !typing && (this.mouseDownR || this.mobileAltFire);

    if (this.playerUnitType === 'tank' || this.playerUnitType === 'apc' || this.playerUnitType === 'truck' || this.playerUnitType === 'bike' || this.playerUnitType === 'sportscar' || this.playerUnitType === 'boat') {
      const movingNow = Math.hypot(this.pVx, this.pVz) > 1.2;
      if (movingNow) this.pFuel = Math.max(0, this.pFuel - dt * 0.45);
      // Dynamic procedural vehicle engine hum (scales with speed & nitro boost!)
      this.audio.tickEngine(dt, Math.hypot(this.pVx, this.pVz) / 38, this.pBoosting, this.playerUnitType === 'sportscar');
      // River boat wake spray & splash particles!
      if (this.playerUnitType === 'boat' && movingNow && Math.random() < 0.45) {
        this.effects.spawnTireSmoke(
          this.pX + Math.sin(this.pYaw) * 3.4,
          WATER_LEVEL + 0.15,
          this.pZ + Math.cos(this.pYaw) * 3.4,
          0xe0f2fe
        );
      }
      // Auto-refuel & repair when parked under the roadside Fuel Station canopy (42, 44)!
      if (this.mapId !== 'urban' && Math.hypot(this.pX - 42, this.pZ - 44) < 12) {
        this.pFuel = Math.min(100, this.pFuel + dt * 32);
        this.pHp = Math.min(this.pMaxHp, this.pHp + dt * 18);
      }
      const fuelMult = this.pFuel > 0 ? 1.0 : 0.25;
      this.pBoosting = shift && (this.playerUnitType === 'truck' || this.playerUnitType === 'bike' || this.playerUnitType === 'sportscar' || this.playerUnitType === 'boat');
      const maxSpd = (this.playerUnitType === 'boat' ? (this.pBoosting ? 34 : 24) : this.playerUnitType === 'sportscar' ? (this.pBoosting ? 54 : 36) : this.playerUnitType === 'bike' ? (this.pBoosting ? 42 : 28) : this.playerUnitType === 'truck' ? (this.pBoosting ? 34 : 24) : this.playerUnitType === 'apc' ? 23 : 19) * fuelMult;
      const moveInput = forwardAxis;
      const turnInput = -strafeAxis;
      this.pYaw += turnInput * dt * (this.playerUnitType === 'sportscar' ? 2.4 : this.playerUnitType === 'bike' ? 2.55 : this.playerUnitType === 'truck' ? 2.1 : 1.7);
      const fx = -Math.sin(this.pYaw), fz = -Math.cos(this.pYaw);
      this.pVx += (fx * moveInput * maxSpd - this.pVx) * Math.min(1, dt * 6);
      this.pVz += (fz * moveInput * maxSpd - this.pVz) * Math.min(1, dt * 6);
      if (this.playerUnitType === 'boat') {
        this.pX = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, this.pX + this.pVx * dt));
        this.pZ = Math.max(-45, Math.min(45, this.pZ + this.pVz * dt));
        this.pY = WATER_LEVEL + 0.15 + Math.sin(this.elapsed * 3.0) * 0.12;
      } else {
        [this.pX, this.pZ] = this.resolveStaticCollisions(this.pX + this.pVx * dt, this.pZ + this.pVz * dt, this.playerUnitType === 'bike' ? 1.5 : 3.0);
        this.pY = this.world.getHeight(this.pX, this.pZ);
      }

      const n = this.world.getNormal(this.pX, this.pZ, this.vTmp1);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(this.upVec, this.pYaw);
      const qSlope = new THREE.Quaternion().setFromUnitVectors(this.upVec, n);
      this.playerParts.root.quaternion.slerp(qSlope.multiply(qYaw), Math.min(1, dt * 10));
      if (this.playerUnitType === 'bike') this.playerParts.root.rotation.z = THREE.MathUtils.lerp(this.playerParts.root.rotation.z, -turnInput * 0.28, dt * 8);
      this.playerParts.root.position.set(this.pX, this.pY, this.pZ);

      let diff = this.pCamYaw - this.pTurretYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pTurretYaw += diff * Math.min(1, dt * 9);
      if (this.playerParts.turret) this.playerParts.turret.rotation.y = this.pTurretYaw - this.pYaw;
      if (this.playerParts.barrel) {
        this.playerParts.barrel.rotation.x = Math.max(-0.18, Math.min(0.45, -this.pCamPitch + 0.14));
        if (this.playerUnitType === 'tank') this.playerParts.barrel.position.z = -1.85 + this.pRecoil * 0.85;
      }
      if (this.playerParts.wheels) {
        const carRig = this.playerUnitType === 'sportscar' ? (this.playerParts.root.userData?.sportsCarRig as SportsCarRig | undefined) : undefined;
        const speedMag = Math.hypot(this.pVx, this.pVz);
        if (carRig) {
          // Exact signed forward speed for accurate rolling, braking & reversing!
          const fwdDot = this.pVx * fx + this.pVz * fz;
          const isReversing = fwdDot < -1.0 || (moveInput < -0.1 && speedMag < 2.2);
          const isBraking = (moveInput < -0.1 && fwdDot > 1.8) || (moveInput === 0 && speedMag < this.carPrevSpeed - 0.12 && speedMag > 2.0);
          const isDrifting = speedMag > 16 && Math.abs(turnInput) > 0.35;
          const accel = (fwdDot - this.carPrevSpeed) / Math.max(dt, 0.008);
          this.carPrevSpeed = fwdDot;

          // 1. Speed-accurate wheel spin & steering front wheels + steering wheel!
          this.carWheelSpin += (fwdDot / WHEEL_RADIUS) * dt;
          this.carSteerAngle = THREE.MathUtils.lerp(this.carSteerAngle, turnInput * 0.48, Math.min(1, dt * 11));
          carRig.wheelPivots.forEach((p) => { p.rotation.y = this.carSteerAngle; });
          carRig.wheelSpinGroups.forEach((w) => { w.rotation.x = -this.carWheelSpin; });
          carRig.steeringWheel.rotation.z = this.carSteerAngle * 2.4;

          // 2. Spring-damper suspension bounce over bumps + pitch/roll body transfer!
          const groundDelta = this.pY - this.carLastGroundY;
          this.carLastGroundY = this.pY;
          this.carSuspVel -= THREE.MathUtils.clamp(groundDelta * 22, -4.5, 4.5);
          this.carSuspVel += (-this.carSuspY * 68 - this.carSuspVel * 9.5) * dt;
          this.carSuspY = THREE.MathUtils.clamp(this.carSuspY + this.carSuspVel * dt, -0.11, 0.14);

          const targetPitch = THREE.MathUtils.clamp(-accel * 0.0042 + (isBraking ? 0.048 : 0), -0.065, 0.07);
          const targetRoll = THREE.MathUtils.clamp(-turnInput * Math.min(1, speedMag / 28) * 0.075, -0.09, 0.09);
          this.carPitch = THREE.MathUtils.lerp(this.carPitch, targetPitch, Math.min(1, dt * 9));
          this.carRoll = THREE.MathUtils.lerp(this.carRoll, targetRoll, Math.min(1, dt * 9));
          carRig.chassis.position.y = this.carSuspY;
          carRig.chassis.rotation.x = this.carPitch;
          carRig.chassis.rotation.z = this.carRoll;

          // 3. Dynamic Brake Lights, Reverse Lights & Nitro Exhaust Flames!
          carRig.brakeLightMat.emissiveIntensity = isBraking ? 4.8 : 0.45;
          carRig.reverseLightMat.emissiveIntensity = isReversing ? 3.8 : 0.0;
          carRig.exhaustFlames.forEach((fl) => {
            fl.visible = this.pBoosting && moveInput >= 0;
            if (fl.visible) {
              const flick = 0.8 + Math.random() * 0.55;
              fl.scale.set(1, flick, 1);
            }
          });

          // 4. Tire Smoke, Off-road Dust & Persistent Skid Marks during drifting / hard braking!
          this.carSmokeTimer -= dt;
          this.carSkidTimer -= dt;
          const offRoad = Math.abs(this.pX) > 10.5 && this.mapId !== 'urban';
          if ((isDrifting || (isBraking && speedMag > 10)) && this.carSmokeTimer <= 0) {
            this.carSmokeTimer = 0.045;
            if (isDrifting) this.audio.tickDrift(dt);
            const dustCol = offRoad ? (this.mapId === 'desert' ? 0xd9be8a : 0x9c927d) : 0xe5e7eb;
            const rx = Math.cos(this.pYaw), rz = -Math.sin(this.pYaw);
            for (const s of [-0.98, 0.98]) {
              const wx = this.pX - fx * 1.42 + rx * s;
              const wz = this.pZ - fz * 1.42 + rz * s;
              this.effects.spawnTireSmoke(wx, this.pY, wz, dustCol);
            }
          }
          if ((isDrifting || (isBraking && speedMag > 12)) && !offRoad && this.carSkidTimer <= 0) {
            this.carSkidTimer = 0.032;
            const rx = Math.cos(this.pYaw), rz = -Math.sin(this.pYaw);
            for (const s of [-0.98, 0.98]) {
              const wx = this.pX - fx * 1.42 + rx * s;
              const wz = this.pZ - fz * 1.42 + rz * s;
              this.effects.spawnSkidMark(wx, this.pY, wz, this.pYaw);
            }
          }
          this.carSpeedBlur = THREE.MathUtils.lerp(
            this.carSpeedBlur,
            Math.max(0, Math.min(1, (speedMag - 26) / 28)) * (this.pBoosting ? 1.0 : 0.65),
            Math.min(1, dt * 6)
          );
        } else {
          const spd = speedMag * (moveInput < 0 ? -1 : 1);
          this.playerParts.wheels.forEach((wh) => (wh.rotation.x -= spd * dt * 0.55));
          this.carSpeedBlur = THREE.MathUtils.lerp(this.carSpeedBlur, 0, Math.min(1, dt * 6));
        }
      }

      if (this.playerUnitType === 'tank') {
        if ((firePressed || space) && this.pFireCd <= 0 && !this.pReloading) {
          if (this.pAmmo > 0) this.firePlayerWeapon('tank_cannon');
          else this.startReload();
        }
        if ((altFirePressed || this.keys.has('KeyE')) && this.pAltFireCd <= 0) this.firePlayerWeapon('coax_mg');
      } else if (this.playerUnitType === 'apc') {
        if ((firePressed || space) && this.pFireCd <= 0 && !this.pReloading) {
          if (this.pAmmo > 0) this.firePlayerWeapon('apc_cannon');
          else this.startReload();
        }
      }
    } else if (this.playerUnitType === 'helicopter') {
      const groundY = this.world.getHeight(this.pX, this.pZ);
      const landed = this.pY <= groundY + 1.4;
      this.pBoosting = shift && !landed;
      if (!landed) this.audio.tickRotor(dt, this.pBoosting);
      const speedMult = this.pBoosting ? 1.75 : 1.0;
      const forward = forwardAxis;
      const strafe = strafeAxis;
      // Q or C = Descend / Land smoothly! E = Take off / Climb!
      const altInput = (!typing && (this.keys.has('KeyE') || this.mobileAltUp) ? 1 : 0) - (!typing && (this.keys.has('KeyQ') || this.keys.has('KeyC') || this.mobileAltDown) ? 1 : 0);
      let yawDiff = this.pCamYaw - this.pYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.pYaw += yawDiff * Math.min(1, dt * 6.5);
      const fx = -Math.sin(this.pYaw), fz = -Math.cos(this.pYaw);
      const rx = Math.cos(this.pYaw), rz = -Math.sin(this.pYaw);
      const hMoveMult = landed ? 0.08 : 1.0;
      this.pVx += ((fx * forward + rx * strafe) * 32 * speedMult * hMoveMult - this.pVx) * Math.min(1, dt * 5.0);
      this.pVz += ((fz * forward + rz * strafe) * 32 * speedMult * hMoveMult - this.pVz) * Math.min(1, dt * 5.0);
      this.pX = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, this.pX + this.pVx * dt));
      this.pZ = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, this.pZ + this.pVz * dt));
      // Real Landing! Floor is groundY itself so Q/C touches right down onto helipad, roof, or road.
      const newGroundY = this.world.getHeight(this.pX, this.pZ);
      this.pY = Math.max(newGroundY + 0.15, Math.min(82, this.pY + altInput * 24 * dt));
      this.playerParts.root.position.set(this.pX, this.pY, this.pZ);
      this.playerParts.root.rotation.order = 'YXZ';
      this.playerParts.root.rotation.y = this.pYaw;
      const tiltScale = landed ? 0 : 1;
      this.playerParts.root.rotation.x = THREE.MathUtils.lerp(this.playerParts.root.rotation.x, -forward * (this.pBoosting ? 0.34 : 0.22) * tiltScale, dt * 6);
      this.playerParts.root.rotation.z = THREE.MathUtils.lerp(this.playerParts.root.rotation.z, -strafe * 0.3 * tiltScale, dt * 6);
      if (this.playerParts.mainRotor) this.playerParts.mainRotor.rotation.y += dt * (landed ? 5 : this.pBoosting ? 42 : 30);
      if (this.playerParts.tailRotor) this.playerParts.tailRotor.rotation.x += dt * (landed ? 8 : 46);
      if (firePressed && this.pAltFireCd <= 0) this.firePlayerWeapon('heli_mg');
      if ((space || this.mobileAltFire) && !typing && this.pFireCd <= 0 && !this.pReloading) {
        if (this.pAmmo > 0) this.firePlayerWeapon('heli_rocket');
        else this.startReload();
      }
    } else {
      this.pBoosting = shift;
      const forward = forwardAxis;
      const strafe = strafeAxis;
      const moveSpeed = shift ? 14.8 : 9.0;
      const fx = -Math.sin(this.pCamYaw), fz = -Math.cos(this.pCamYaw);
      const rx = Math.cos(this.pCamYaw), rz = -Math.sin(this.pCamYaw);
      let mx = fx * forward + rx * strafe, mz = fz * forward + rz * strafe;
      const mlen = Math.hypot(mx, mz);
      if (mlen > 1.0) { mx /= mlen; mz /= mlen; }
      this.pVx = mx * moveSpeed; this.pVz = mz * moveSpeed;
      [this.pX, this.pZ] = this.resolveStaticCollisions(this.pX + this.pVx * dt, this.pZ + this.pVz * dt, 1.0);
      const groundY = this.world.getHeight(this.pX, this.pZ);
      if (space && this.pGrounded) { this.pVy = 11.8; this.pGrounded = false; }
      this.pVy -= 28 * dt; this.pY += this.pVy * dt;
      if (this.pY <= groundY) { this.pY = groundY; this.pVy = 0; this.pGrounded = true; }
      this.pYaw = this.pCamYaw;
      this.playerParts.root.position.set(this.pX, this.pY, this.pZ);
      this.playerParts.root.rotation.set(0, this.pYaw, 0);
      if (mlen > 0.1 && this.pGrounded) {
        this.pAnimPhase += dt * (shift ? 15 : 9.5);
        const sw = Math.sin(this.pAnimPhase) * (shift ? 0.85 : 0.55);
        if (this.playerParts.leftLeg) this.playerParts.leftLeg.rotation.x = sw;
        if (this.playerParts.rightLeg) this.playerParts.rightLeg.rotation.x = -sw;
      } else {
        if (this.playerParts.leftLeg) this.playerParts.leftLeg.rotation.x *= 0.85;
        if (this.playerParts.rightLeg) this.playerParts.rightLeg.rotation.x *= 0.85;
      }
      if (this.playerParts.rightArm) {
        this.playerParts.rightArm.rotation.x = 1.54 - this.pCamPitch * 0.72 - this.pRecoil * 0.16;
      }
      const fireHeld = !typing && (this.mouseDownL || this.touchFire);
      // Auto-shoot checks if any enemy sits near center of camera view
      let autoTriggered = false;
      if (this.autoShoot && !typing) {
        const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        for (const e of this.entities) {
          if (e.faction === this.playerTeam || e.isJet) continue;
          const toE = this.vTmp1.set(e.x - this.camera.position.x, e.y + 1.5 - this.camera.position.y, e.z - this.camera.position.z);
          if (toE.length() < 120 && toE.normalize().dot(camDir) > 0.965 && this.hasLineOfSight(this.pX, this.pY + 2, this.pZ, e.x, e.y + 1.5, e.z)) {
            autoTriggered = true;
            break;
          }
        }
      }
      // Zip-line traversal!
      if (this.activeZip) {
        this.activeZip.t += dt * 0.52;
        const z = this.activeZip;
        const t = Math.min(1, z.t);
        this.pX = THREE.MathUtils.lerp(z.x1, z.x2, t);
        this.pY = THREE.MathUtils.lerp(z.y1, z.y2, t);
        this.pZ = THREE.MathUtils.lerp(z.z1, z.z2, t);
        this.playerParts.root.position.set(this.pX, this.pY, this.pZ);
        if (t >= 1) this.activeZip = null;
        return;
      }

      // Swimming in river water detection
      const rawWaterH = this.world.getRawTerrainHeight(this.pX, this.pZ);
      this.swimming = !this.world.isOnBridge(this.pX, this.pZ) && rawWaterH < WATER_LEVEL - 0.35;

      // Tactical Slide momentum burst (Shift + C)
      let slideMult = 1.0;
      if (this.sliding) {
        this.slideTimer -= dt;
        slideMult = 1.48;
        if (this.slideTimer <= 0) { this.sliding = false; this.crouching = false; }
      }

      // Terrain-aware footstep audio
      if (mlen > 0.15 && this.pGrounded) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          this.stepTimer = shift ? 0.28 : 0.42;
          const surf = this.swimming ? 'water' : Math.abs(this.pX) < 10 ? 'road' : 'dirt';
          this.audio.playFootstep(surf);
        }
      }

      if ((fireHeld || autoTriggered) && this.pFireCd <= 0 && !this.pReloading) {
        this.fireSoldierCatalogWeapon();
      }
      if (slideMult > 1) {
        this.pX += Math.sin(-this.pYaw) * 6 * dt;
        this.pZ -= Math.cos(this.pYaw) * 6 * dt;
      }
      // Parachute landing glide!
      if (this.parachuting) {
        const gY = this.world.getHeight(this.pX, this.pZ);
        this.pY -= 16 * dt;
        this.pX = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, this.pX + mx * 24 * dt));
        this.pZ = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, this.pZ + mz * 24 * dt));
        if (this.parachuteMesh) this.parachuteMesh.position.set(this.pX, this.pY, this.pZ);
        this.playerParts.root.position.set(this.pX, this.pY, this.pZ);
        if (this.pY <= gY) {
          this.pY = gY;
          this.parachuting = false;
          if (this.parachuteMesh) { this.scene.remove(this.parachuteMesh); this.parachuteMesh = null; }
          this.cb.onBanner('TOUCHDOWN!', 'FIND COVER, LOOT & SURVIVE THE SAFE ZONE');
        }
        return;
      }

      // Crouch / Prone visual stance
      if (this.playerParts.torso) this.playerParts.torso.position.y = this.prone ? 0.45 : this.crouching ? 0.98 : 1.32;
      if (this.playerParts.root) this.playerParts.root.rotation.x = this.prone ? -1.35 : 0;
      // Right click toggles/holds scope in soldier mode
      if (this.mouseDownR) this.adsActive = true;
      else if (this.playerUnitType === 'soldier' && !this.adsActive) this.adsActive = false;
    }
  }

  private updateRemotePlayers(dt: number) {
    for (const [id, rp] of this.remotePlayers) {
      if (this.elapsed - rp.lastSeen > 8) {
        this.removeRemotePlayer(id);
        continue;
      }
      rp.x = THREE.MathUtils.lerp(rp.x, rp.targetX, Math.min(1, dt * 12));
      rp.y = THREE.MathUtils.lerp(rp.y, rp.targetY, Math.min(1, dt * 12));
      rp.z = THREE.MathUtils.lerp(rp.z, rp.targetZ, Math.min(1, dt * 12));
      rp.parts.root.position.set(rp.x, rp.y, rp.z);
      rp.parts.root.rotation.set(0, rp.yaw, 0);
      if (rp.parts.turret) rp.parts.turret.rotation.y = rp.turretYaw - rp.yaw;
      if (rp.parts.mainRotor) rp.parts.mainRotor.rotation.y += dt * (rp.boosting ? 40 : 28);
      if (rp.parts.tailRotor) rp.parts.tailRotor.rotation.x += dt * 42;
      if (rp.unitType === 'soldier' && rp.speed > 0.5) {
        rp.animPhase += dt * 10;
        const sw = Math.sin(rp.animPhase) * 0.65;
        if (rp.parts.leftLeg) rp.parts.leftLeg.rotation.x = sw;
        if (rp.parts.rightLeg) rp.parts.rightLeg.rotation.x = -sw;
      }
    }
  }

  private getAimPoint(): THREE.Vector3 {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    return this.camera.position.clone().addScaledVector(dir, 140);
  }

  private firePlayerWeapon(wep: 'tank_cannon' | 'apc_cannon' | 'coax_mg' | 'heli_mg' | 'heli_rocket' | 'soldier_rifle' | 'soldier_sniper') {
    const aimPt = this.getAimPoint();
    const muzzle = this.vTmp2.set(this.pX, this.pY + 2.2, this.pZ);
    if (this.playerParts?.muzzlePoint) this.playerParts.muzzlePoint.getWorldPosition(muzzle);
    const dir = this.vTmp3.copy(aimPt).sub(muzzle).normalize();

    let kind: Projectile['kind'] = 'bullet';
    let vx = dir.x * 140, vy = dir.y * 140, vz = dir.z * 140;
    let dmg = 26, blast = 0, grav = 1.5;

    if (wep === 'tank_cannon') {
      this.pAmmo--; this.pFireCd = 0.9; this.pRecoil = 1.0; this.screenShake = Math.max(this.screenShake, 0.35);
      this.audio.playCannon(0.95); this.effects.spawnMuzzleFlash(muzzle, dir, 3.2);
      kind = 'shell'; vx = dir.x * 115; vy = dir.y * 115 + 3.2; vz = dir.z * 115; dmg = 118; blast = 8.5; grav = 4.8;
    } else if (wep === 'apc_cannon') {
      this.pAmmo--; this.pFireCd = 0.16; this.audio.playRifle(0.65, 0.6);
      this.effects.spawnMuzzleFlash(muzzle, dir, 1.5);
      kind = 'bullet'; vx = dir.x * 138; vy = dir.y * 138; vz = dir.z * 138; dmg = 34; blast = 0; grav = 1.5;
    } else if (wep === 'coax_mg') {
      this.pAltFireCd = 0.11; this.audio.playRifle(0.4, 0.72);
      this.effects.spawnMuzzleFlash(muzzle, dir, 1.1);
      dmg = 18; grav = 1.8;
    } else if (wep === 'heli_mg') {
      this.pAltFireCd = 0.085; this.audio.playRifle(0.45, 0.85);
      this.effects.spawnMuzzleFlash(muzzle, dir, 1.3);
      vx = dir.x * 145; vy = dir.y * 145; vz = dir.z * 145; dmg = 22; grav = 2.2;
    } else if (wep === 'heli_rocket') {
      this.pAmmo--; this.pFireCd = 0.28; this.screenShake = Math.max(this.screenShake, 0.22);
      this.audio.playRocket(0.75); this.effects.spawnMuzzleFlash(muzzle, dir, 2.0);
      kind = 'rocket'; vx = dir.x * 105; vy = dir.y * 105; vz = dir.z * 105; dmg = 92; blast = 9.5; grav = 2.5;
    } else if (wep === 'soldier_sniper') {
      this.slot2Ammo--; this.pFireCd = 0.72; this.pRecoil = 1.0; this.screenShake = Math.max(this.screenShake, 0.25);
      this.audio.playCannon(0.55); this.effects.spawnMuzzleFlash(muzzle, dir, 1.5);
      vx = dir.x * 210; vy = dir.y * 210; vz = dir.z * 210; dmg = 95; grav = 0.5;
    } else {
      this.pAmmo--; this.pFireCd = 0.115; this.pRecoil = 0.7; this.audio.playRifle(0.55, 1.05);
      this.effects.spawnMuzzleFlash(muzzle, dir, 0.95);
      dmg = 28; grav = 1.5;
    }

    this.spawnProjectile(this.playerTeam, kind, muzzle.x, muzzle.y, muzzle.z, vx, vy, vz, dmg, blast, grav);
    if (this.mp.getRoomCode()) {
      this.mp.sendFire({ kind, x: muzzle.x, y: muzzle.y, z: muzzle.z, vx, vy, vz });
    }
    if (this.pAmmo === 0 && this.pMaxAmmo > 0) this.startReload();
  }

  private spawnProjectile(
    faction: Faction, kind: Projectile['kind'], x: number, y: number, z: number,
    vx: number, vy: number, vz: number, damage: number, blastRadius: number, gravity: number,
    isRemote = false, ownerId?: string
  ) {
    const geo = kind === 'shell' ? this.shellGeo : kind === 'rocket' ? this.rocketGeo : kind === 'bomb' ? this.bombGeo : this.bulletGeo;
    const color = faction === 'ally' ? 0xffe066 : kind === 'bomb' ? 0xff4500 : 0xff5a36;
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.lookAt(x + vx, y + vy, z + vz);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, faction, kind, x, y, z, vx, vy, vz, damage, blastRadius, life: kind === 'bullet' ? 1.8 : 4.2, gravity, trailTimer: 0, isRemote, ownerId });
  }

  private shouldTrafficStop(x: number, z: number, dir: number): boolean {
    // 1. Stop behind lowered railway level crossing gates when train is near!
    if (Math.abs(x) < 12 && this.train && this.train.x > -115 && this.train.x < 175) {
      const distRail = (this.world.railwayZ - z) * dir;
      if (distRail > 5 && distRail < 15) return true;
    }
    // 2. Stop at RED traffic lights at highway/city intersections!
    if (this.world.trafficLightState.phase === 'red' && Math.abs(x) < 12) {
      for (const tz of this.world.trafficLightState.zPositions) {
        const distLight = (tz - z) * dir;
        if (distLight > 8 && distLight < 16) return true;
      }
    }
    return false;
  }

  private updateWeather(dt: number) {
    const isRainy = this.weather === 'rain' || this.weather === 'storm';
    if (!isRainy) {
      if (this.rainPoints) this.rainPoints.visible = false;
      return;
    }
    this.audio.tickRainAmbience(dt, this.weather === 'storm');
    this.ensureRainPoints();
    if (!this.rainPoints) return;
    this.rainPoints.visible = true;
    this.rainPoints.position.set(this.pX, this.pY, this.pZ);
    const pos = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - (this.weather === 'storm' ? 68 : 52) * dt;
      if (y < -4) y = 48;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;

    if (this.weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 5 + Math.random() * 8;
        this.damageFlash = 0;
        const flashEl = document.getElementById('flash-overlay');
        if (flashEl) {
          flashEl.style.opacity = '0.58';
          setTimeout(() => { flashEl.style.opacity = '0'; }, 95);
        }
        this.audio.playThunder();
      }
    }
  }

  private updateSafeZone(dt: number) {
    if (!this.safeZone || !this.zoneMesh) return;
    if (this.safeZone.radius > this.safeZone.targetRadius) {
      this.safeZone.radius = Math.max(this.safeZone.targetRadius, this.safeZone.radius - 3.6 * dt);
      this.zoneMesh.scale.set(this.safeZone.radius, 1, this.safeZone.radius);
    }
    const dist = Math.hypot(this.pX - this.safeZone.x, this.pZ - this.safeZone.z);
    this.safeZone.playerOutside = dist > this.safeZone.radius;
    if (this.safeZone.playerOutside && !this.parachuting) {
      this.zoneTickTimer -= dt;
      if (this.zoneTickTimer <= 0) {
        this.zoneTickTimer = 1.0;
        this.damagePlayer(6);
      }
    }
  }

  private updateGrenades(dt: number) {
    for (let i = this.thrownGrenades.length - 1; i >= 0; i--) {
      const g = this.thrownGrenades[i];
      g.fuse -= dt;
      g.vy -= 26 * dt;
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      const gy = this.world.getHeight(g.x, g.z) + 0.25;
      if (g.y < gy) { g.y = gy; g.vy *= -0.35; g.vx *= 0.65; g.vz *= 0.65; }
      if (this.isPointInsideWall(g.x, g.y, g.z, 0.2)) { g.vx *= -0.45; g.vz *= -0.45; }
      g.mesh.position.set(g.x, g.y, g.z);
      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.thrownGrenades.splice(i, 1);
        this.applyExplosion(g.x, g.y, g.z, 15, 130, this.playerTeam, true);
      }
    }
  }

  private updateCivilians(dt: number) {
    // --- Moving Train & Automatic Railway Crossing Gates ---
    if (this.train) {
      this.train.x += this.train.speed * dt;
      if (this.train.x > 460) this.train.x = -380;
      this.train.root.position.set(this.train.x, 3.0, this.world.railwayZ);
      this.train.smokeTimer -= dt;
      if (this.train.smokeTimer <= 0) {
        this.train.smokeTimer = 0.28;
        const sp = this.vTmp1;
        this.train.smokePoint.getWorldPosition(sp);
        this.effects.spawnTrail(sp.x, sp.y, sp.z, 0xd4d4d8, 1.35);
      }

      const gateClose = this.train.x > -120 && this.train.x < 180;
      const targetAngle = gateClose ? 0 : Math.PI * 0.44; // 0 = lowered horizontal across road!
      this.world.crossingGates.forEach((g) => {
        g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, targetAngle, Math.min(1, dt * 4));
      });
      const blink = Math.sin(this.elapsed * 12) > 0;
      this.world.crossingBeacons.forEach((m) => {
        m.color.setHex(gateClose ? (blink ? 0xff2222 : 0x550808) : 0x2a1414);
      });
    }

    // --- Police Patrol Vans (flashing red & blue sirens!) ---
    const sirenPhase = Math.sin(this.elapsed * 14) > 0;
    for (const pv of this.policeVans) {
      const stop = this.shouldTrafficStop(pv.x, pv.z, pv.dir) || Math.hypot(pv.x - this.pX, pv.z - this.pZ) < 10;
      const spd = stop ? 0 : pv.speed;
      pv.z += pv.dir * spd * dt;
      if (pv.z > 195) pv.z = -195;
      if (pv.z < -195) pv.z = 195;
      pv.y = this.world.getHeight(pv.x, pv.z);
      pv.parts.root.position.set(pv.x, pv.y, pv.z);
      pv.parts.root.rotation.y = pv.dir > 0 ? Math.PI : 0;
      pv.parts.sirenRed.color.setHex(sirenPhase ? 0xff1111 : 0x330808);
      pv.parts.sirenBlue.color.setHex(sirenPhase ? 0x081833 : 0x2299ff);
      if (pv.parts.wheels && spd > 0) pv.parts.wheels.forEach((w) => (w.rotation.x -= spd * dt * 0.65));
    }

    // --- Army Moving Patrol Convoys ---
    for (const ap of this.armyPatrols) {
      ap.z += ap.dir * ap.speed * dt;
      if (ap.z > 180) ap.z = -180;
      if (ap.z < -180) ap.z = 180;
      ap.parts.root.position.set(ap.x, this.world.getHeight(ap.x, ap.z), ap.z);
      ap.parts.root.rotation.y = ap.dir > 0 ? Math.PI : 0;
      if (ap.parts.wheels) ap.parts.wheels.forEach((w) => (w.rotation.x -= ap.speed * dt * 0.6));
      if (ap.parts.turret) ap.parts.turret.rotation.y = Math.sin(this.elapsed * 0.9) * 0.5;
    }

    // Civilian traffic (sedans, taxis, vans, buses) obeying traffic lights & railway gates!
    for (const c of this.civCars) {
      const distP = Math.hypot(c.x - this.pX, c.z - this.pZ);
      const stopForSignal = this.shouldTrafficStop(c.x, c.z, c.dir);
      const speedFactor = stopForSignal ? 0 : distP < 11 ? 0.15 : 1.0;
      c.z += c.dir * c.speed * speedFactor * dt;
      if (c.z > 195) c.z = -195;
      if (c.z < -195) c.z = 195;
      c.y = this.world.getHeight(c.x, c.z);
      c.parts.root.position.set(c.x, c.y, c.z);
      c.parts.root.rotation.y = c.dir > 0 ? Math.PI : 0;
      if (c.parts.wheels && speedFactor > 0) c.parts.wheels.forEach((w) => (w.rotation.x -= c.speed * speedFactor * dt * 0.65));
    }

    // Pedestrians & Bazaar Shoppers strolling (shoppers pause outside stalls!)
    for (const p of this.pedestrians) {
      if (p.isShopper && p.pauseTimer !== undefined) {
        if (p.pauseTimer > 0) {
          p.pauseTimer -= dt;
          if (p.parts.leftLeg) p.parts.leftLeg.rotation.x *= 0.85;
          if (p.parts.rightLeg) p.parts.rightLeg.rotation.x *= 0.85;
          continue;
        }
        if (Math.random() < 0.006) p.pauseTimer = 1.6 + Math.random() * 2.2;
      }
      p.z += p.dir * p.speed * dt;
      const minZ = p.minZ ?? -160;
      const maxZ = p.maxZ ?? 160;
      if (p.z > maxZ || p.z < minZ) p.dir *= -1;
      p.y = this.world.getHeight(p.x, p.z);
      p.parts.root.position.set(p.x, p.y, p.z);
      p.parts.root.rotation.y = p.dir > 0 ? Math.PI : 0;
      p.animPhase += dt * 6.5;
      const sw = Math.sin(p.animPhase) * 0.48;
      if (p.parts.leftLeg) p.parts.leftLeg.rotation.x = sw;
      if (p.parts.rightLeg) p.parts.rightLeg.rotation.x = -sw;
      if (p.parts.leftArm) p.parts.leftArm.rotation.x = -sw * 0.6;
      if (p.parts.rightArm) p.parts.rightArm.rotation.x = sw * 0.6;
    }
  }

  private updateIntelProps(dt: number) {
    for (const ip of this.intelProps) {
      if (ip.collected) continue;
      // Only the CURRENT sequential clue is visible & collectible!
      if (ip.stepOrder !== this.currentClueIndex) {
        ip.mesh.visible = false;
        continue;
      }
      ip.mesh.visible = true;
      ip.mesh.rotation.y += dt * (ip.kind === 'intel' ? 1.8 : 0.7);
      if (ip.kind === 'intel') {
        ip.mesh.position.y = ip.y + Math.sin(this.elapsed * 3.0 + ip.id) * 0.35;
      }
      const grabDist = this.playerUnitType === 'helicopter' ? 18 : 8.5;
      if (Math.hypot(ip.x - this.pX, ip.z - this.pZ) < grabDist) {
        ip.collected = true;
        ip.mesh.visible = false;
        this.audio.playPickup();
        this.currentClueIndex++;
        if (ip.kind === 'intel') {
          this.intelCollected++;
          this.score += 300;
          this.cb.onKillFeed({ text: `CLUE ${this.currentClueIndex} FOUND (+300)`, kind: 'intel', age: 0 });
        } else {
          this.rescuedCount++;
          this.score += 500;
          this.cb.onKillFeed({ text: 'INFORMANT RESCUED (+500)', kind: 'pickup', age: 0 });
        }
        // Reveal next clue OR reveal the hidden mastermind target once all clues are found!
        const nextClue = this.intelProps.find((p) => p.stepOrder === this.currentClueIndex);
        if (nextClue) {
          nextClue.mesh.visible = true;
          this.cb.onBanner(`CLUE ${this.currentClueIndex + 1} UNLOCKED!`, nextClue.hint);
          this.cb.onRadio(`CID HQ: ${nextClue.hint}`);
        } else if (this.hiddenTargetId === null && !this.hiddenTargetDefeated) {
          this.spawnHiddenTarget();
        }
        this.checkCampaignCompletion();
      }
    }
  }

  private getCampaignChallenges(): ChallengeItem[] {
    const list: ChallengeItem[] = [];
    // Show exact LIMITED Tanks, Helicopters, & Soldiers remaining in BOTH Mission AND Combat modes!
    if (this.mode === 'tank' || this.mode === 'helicopter' || this.mode === 'soldier') {
      if (this.tanksGoal > 0) list.push({ id: 'tanks', label: 'Enemy Tanks', current: Math.min(this.tanksKilled, this.tanksGoal), target: this.tanksGoal, done: this.tanksKilled >= this.tanksGoal });
      if (this.helisGoal > 0) list.push({ id: 'helis', label: 'Enemy Helicopters', current: Math.min(this.helisKilled, this.helisGoal), target: this.helisGoal, done: this.helisKilled >= this.helisGoal });
      if (this.soldiersGoal > 0) list.push({ id: 'soldiers', label: 'Enemy Soldiers', current: Math.min(this.soldiersKilled, this.soldiersGoal), target: this.soldiersGoal, done: this.soldiersKilled >= this.soldiersGoal });
      return list;
    }
    if (this.mode !== 'campaign' || !this.activeLevel) return [];
    const l = this.activeLevel;
    if (l.intelTarget > 0) list.push({ id: 'intel', label: 'Intel Cases', current: Math.min(this.intelCollected, l.intelTarget), target: l.intelTarget, done: this.intelCollected >= l.intelTarget });
    if (l.rescueTarget > 0) list.push({ id: 'rescue', label: 'Rescue Informant', current: Math.min(this.rescuedCount, l.rescueTarget), target: l.rescueTarget, done: this.rescuedCount >= l.rescueTarget });
    if (l.radarTarget > 0) list.push({ id: 'radar', label: 'Destroy Radars', current: Math.min(this.radarsDestroyed, l.radarTarget), target: l.radarTarget, done: this.radarsDestroyed >= l.radarTarget });
    if (this.tanksGoal > 0) list.push({ id: 'tanks', label: 'Enemy Tanks', current: Math.min(this.tanksKilled, this.tanksGoal), target: this.tanksGoal, done: this.tanksKilled >= this.tanksGoal });
    if (this.helisGoal > 0) list.push({ id: 'helis', label: 'Enemy Helicopters', current: Math.min(this.helisKilled, this.helisGoal), target: this.helisGoal, done: this.helisKilled >= this.helisGoal });
    if (this.soldiersGoal > 0) list.push({ id: 'soldiers', label: 'Enemy Soldiers', current: Math.min(this.soldiersKilled, this.soldiersGoal), target: this.soldiersGoal, done: this.soldiersKilled >= this.soldiersGoal });
    if (this.intelProps.length > 0) {
      list.push({ id: 'boss', label: 'Find & Shoot Target', current: this.hiddenTargetDefeated ? 1 : 0, target: 1, done: this.hiddenTargetDefeated });
    }
    return list;
  }

  private checkCampaignCompletion() {
    if (this.mode !== 'campaign' || !this.activeLevel || this.state !== 'playing') return;
    const challenges = this.getCampaignChallenges();
    if (challenges.length > 0 && challenges.every((c) => c.done)) {
      this.score += this.activeLevel.rewardScore;
      const nextNum = this.activeLevel.number + 1;
      const hasNext = nextNum <= CAMPAIGN_LEVELS.length;
      if (hasNext && nextNum > this.unlockedLevel) {
        this.unlockedLevel = nextNum;
        try { localStorage.setItem(UNLOCKED_LEVEL_KEY, String(this.unlockedLevel)); } catch { /* ignore */ }
      }
      this.audio.playPickup();
      this.finishGame(
        true,
        `LEVEL 0${this.activeLevel.number} COMPLETE!`,
        `All CID challenges cleared! Bonus +${this.activeLevel.rewardScore}. Civilians harmed: ${this.civiliansHarmed}.`,
        hasNext
      );
    }
  }

  private penalizeCivilian(x: number, y: number, z: number) {
    this.civiliansHarmed++;
    this.score = Math.max(0, this.score - 100);
    this.heatStars = Math.min(5, this.heatStars + 1);
    this.effects.spawnBloodHit(x, y + 1.2, z, true);
    this.effects.spawnBloodDecal(x, this.world.getHeight(x, z), z);
    this.cb.onKillFeed({ text: 'CIVILIAN HARMED! (-100 PENALTY)', kind: 'warn', age: 0 });
    this.cb.onRadio('CID HQ: CEASE FIRE! PROTECT COMMON CITIZENS!');
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt; p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);

      if (p.kind !== 'bullet') {
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = p.kind === 'rocket' ? 0.028 : 0.05;
          this.effects.spawnTrail(p.x, p.y, p.z, p.kind === 'rocket' ? 0xd9d2c5 : 0xaaa295, p.kind === 'rocket' ? 1.0 : 0.65);
        }
      }

      let hit = false;
      let hitBlood = false;
      let hitWall = false;
      const groundY = this.world.getHeight(p.x, p.z);
      if (p.y <= groundY + 0.15) hit = true;

      // Solid wall / building / bunker / barrier cover check!
      if (!hit && this.isPointInsideWall(p.x, p.y, p.z, 0.25)) {
        hit = true;
        hitWall = true;
        this.effects.spawnImpact(p.x, p.y, p.z, true);
      }

      // Hit remote players (PVP with friends!)
      if (!hit && !p.isRemote) {
        for (const rp of this.remotePlayers.values()) {
          if (rp.team === p.faction) continue;
          const r = rp.unitType === 'soldier' ? 1.5 : 3.6;
          if (Math.hypot(p.x - rp.x, p.z - rp.z) <= r && p.y >= rp.y - 1 && p.y <= rp.y + 4) {
            hit = true;
            if (rp.unitType === 'soldier') { hitBlood = true; this.effects.spawnBloodHit(p.x, p.y, p.z, p.kind !== 'bullet'); }
            else this.effects.spawnSparks(p.x, p.y, p.z, 7);
            this.mp.sendHitPlayer(rp.id, p.damage);
            this.hitmarkerAlpha = 1; this.audio.playHitmarker();
            break;
          }
        }
      }

      // Hit AI entities
      if (!hit) {
        for (const e of this.entities) {
          if (e.faction === p.faction) continue;
          if (Math.hypot(p.x - e.x, p.z - e.z) <= e.radius + (p.kind === 'bullet' ? 0.6 : 1.0) && p.y >= e.y - 1.2 && p.y <= e.y + e.height + 1.2) {
            hit = true;
            if (e.kind.includes('soldier')) {
              hitBlood = true;
              this.effects.spawnBloodHit(p.x, p.y, p.z, p.damage >= 40);
            } else {
              this.effects.spawnSparks(p.x, p.y, p.z, 5);
            }
            if (p.blastRadius <= 0) this.damageEntity(e, p.damage, !p.isRemote && p.faction === this.playerTeam);
            break;
          }
        }
      }

      // Hit player from AI
      if (!hit && p.faction !== this.playerTeam && !p.isRemote) {
        const pRad = this.playerUnitType === 'soldier' ? 1.3 : 3.4;
        if (Math.hypot(p.x - this.pX, p.z - this.pZ) <= pRad && p.y >= this.pY - 1 && p.y <= this.pY + 3.6) {
          hit = true;
          if (this.playerUnitType === 'soldier') this.effects.spawnBloodHit(p.x, p.y, p.z, false);
          if (this.pUnitHitDir(p.x, p.z)) this.damageDirAngle = this.pUnitHitDir(p.x, p.z);
          if (p.blastRadius <= 0) this.damagePlayer(p.damage);
        }
      }

      // Check hitting civilian cars or pedestrians (CID rule: penalty!)
      if (!hit && p.faction === this.playerTeam && !p.isRemote) {
        for (let ci = this.civCars.length - 1; ci >= 0; ci--) {
          const c = this.civCars[ci];
          if (Math.hypot(p.x - c.x, p.z - c.z) <= c.radius && p.y <= c.y + 3.2) {
            hit = true;
            this.effects.spawnSparks(p.x, p.y, p.z, 5);
            c.hp -= p.damage;
            if (c.hp <= 0) {
              this.scene.remove(c.parts.root);
              this.civCars.splice(ci, 1);
              this.effects.spawnExplosion(c.x, c.y + 1, c.z, false, true);
              this.penalizeCivilian(c.x, c.y, c.z);
            }
            break;
          }
        }
        if (!hit) {
          for (let pi = this.pedestrians.length - 1; pi >= 0; pi--) {
            const ped = this.pedestrians[pi];
            if (Math.hypot(p.x - ped.x, p.z - ped.z) <= 1.25 && p.y <= ped.y + 2.5) {
              hit = true;
              this.scene.remove(ped.parts.root);
              this.pedestrians.splice(pi, 1);
              this.penalizeCivilian(ped.x, ped.y, ped.z);
              break;
            }
          }
        }
      }

      // Hit destructibles
      if (!hit) {
        for (const d of this.world.destructibles) {
          if (d.destroyed) continue;
          if (Math.hypot(p.x - d.x, p.z - d.z) <= d.radius + 0.8 && p.y >= d.y - 0.5 && p.y <= d.y + 6.5) {
            hit = true;
            if (p.blastRadius <= 0) this.damageDestructible(d, p.damage, p.faction === this.playerTeam);
            break;
          }
        }
      }

      if (hit || p.life <= 0) {
        if (hit) {
          if (p.blastRadius > 0) this.applyExplosion(p.x, Math.max(p.y, groundY), p.z, p.blastRadius, p.damage, p.faction, p.kind === 'bomb');
          else if (!hitBlood && !hitWall) this.effects.spawnImpact(p.x, p.y, p.z, true);
        }
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.MeshBasicMaterial).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private applyExplosion(x: number, y: number, z: number, radius: number, maxDmg: number, faction: Faction, big = false) {
    this.effects.spawnExplosion(x, y, z, big || radius > 10, true);
    const distP = Math.hypot(x - this.pX, z - this.pZ);
    this.audio.playExplosion(distP, big);
    if (distP < 50) this.screenShake = Math.max(this.screenShake, (1 - distP / 50) * (big ? 0.95 : 0.45));
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.faction === faction && faction === this.playerTeam) continue;
      const d = Math.hypot(e.x - x, e.y - y, e.z - z);
      if (d <= radius + e.radius) this.damageEntity(e, maxDmg * Math.max(0.25, 1 - d / (radius + 2)), faction === this.playerTeam);
    }
    if (faction !== this.playerTeam) {
      const dp = Math.hypot(this.pX - x, this.pY - y, this.pZ - z);
      // Player taking cover behind a solid wall, house, shop, bunker or barrier is completely protected!
      if (dp <= radius + 3 && this.hasLineOfSight(x, y + 0.9, z, this.pX, this.pY + 1.4, this.pZ)) {
        this.damagePlayer(maxDmg * 0.55 * Math.max(0.2, 1 - dp / (radius + 4)));
      }
    }
    for (const d of this.world.destructibles) {
      if (!d.destroyed && Math.hypot(d.x - x, d.z - z) <= radius + d.radius) this.damageDestructible(d, maxDmg, faction === this.playerTeam);
    }
  }

  private damageDestructible(d: BattlefieldWorld['destructibles'][number], dmg: number, byAlly: boolean) {
    if (d.destroyed) return;
    d.hp -= dmg;
    if (byAlly) { this.hitmarkerAlpha = 1; this.audio.playHitmarker(); }
    if (d.hp <= 0) {
      d.destroyed = true; d.mesh.visible = false;
      if (d.kind === 'crate') {
        this.effects.spawnImpact(d.x, d.y + 0.8, d.z, false);
        this.spawnPickup(d.x, d.z, Math.random() < 0.6 ? 'health' : 'ammo');
        if (byAlly) { this.score += 50; this.cb.onKillFeed({ text: 'SUPPLY CRATE (+50)', kind: 'pickup', age: 0 }); }
      } else if (d.kind === 'barrel') {
        this.applyExplosion(d.x, d.y + 0.5, d.z, 13, 145, this.playerTeam, true);
      } else if (d.kind === 'radar') {
        this.applyExplosion(d.x, d.y + 1.5, d.z, 15, 130, this.playerTeam, true);
        this.radarsDestroyed++;
        this.score += 350; this.airstrikeCharge = Math.min(1, this.airstrikeCharge + 0.35);
        this.cb.onKillFeed({ text: 'OPFOR RADAR DESTROYED (+350)', kind: 'kill', age: 0 });
        this.checkCampaignCompletion();
      }
    }
  }

  private damageEntity(e: Entity, dmg: number, byPlayerTeam: boolean) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    if (byPlayerTeam) { this.hitmarkerAlpha = 1; this.audio.playHitmarker(); }
    if (e.hp <= 0) {
      const idx = this.entities.indexOf(e);
      if (idx !== -1) this.entities.splice(idx, 1);
      this.scene.remove(e.parts.root);
      if (e.kind.includes('soldier')) {
        this.effects.spawnBloodHit(e.x, e.y + 1.4, e.z, true);
        this.effects.spawnBloodDecal(e.x, this.world.getHeight(e.x, e.z), e.z);
      } else {
        this.effects.spawnExplosion(e.x, e.y + (e.isAir ? 0 : 1.0), e.z, true, !e.isAir);
      }
      this.audio.playExplosion(Math.hypot(e.x - this.pX, e.z - this.pZ), !e.kind.includes('soldier'));

      if (e.faction !== this.playerTeam) {
        this.kills++; this.waveKills++;
        if (e.kind === 'tank_enemy') this.tanksKilled++;
        else if (e.kind === 'heli_attack' || e.kind === 'heli_transport') this.helisKilled++;
        else if (e.kind === 'soldier_enemy') this.soldiersKilled++;
        this.heatStars = Math.min(5, 1 + Math.floor(this.kills / 4));
        this.combo = Math.min(8, this.combo + 1); this.comboTimer = 5.5;
        const pts = e.scoreValue * Math.max(1, this.combo);
        this.score += pts;
        this.pXp += 75;
        if (this.hiddenTargetId !== null && e.id === this.hiddenTargetId) {
          this.hiddenTargetDefeated = true;
          this.hiddenTargetId = null;
          this.cb.onBanner('HIDDEN TARGET ELIMINATED!', 'EXCELLENT WORK, AGENT (+800 BONUS)');
          this.cb.onRadio('CID HQ: MASTERMIND NEUTRALIZED! MISSION SUCCESS!');
        }
        try { localStorage.setItem(PLAYER_XP_KEY, String(this.pXp)); } catch { /* ignore */ }
        this.airstrikeCharge = Math.min(1, this.airstrikeCharge + 0.14);
        this.cb.onKillFeed({ text: `${e.kind.replace('_', ' ').toUpperCase()} (+${pts})`, kind: 'kill', age: 0 });
        if (!e.isAir && Math.random() < 0.45) this.spawnPickup(e.x, e.z, this.pHp < this.pMaxHp * 0.65 ? 'health' : 'ammo');
        if (this.mode === 'br') {
          const left = this.entities.filter((x) => x.faction !== this.playerTeam && !x.isJet).length;
          if (left === 0) this.finishGame(true, 'BOOYAH! WINNER WINNER!', `Last survivor standing in Battle Royale! Kills: ${this.kills}`);
        } else if (this.mode === 'campaign') {
          this.checkCampaignCompletion();
        } else if (this.mode === 'tank' || this.mode === 'helicopter' || this.mode === 'soldier') {
          if (this.tanksKilled >= this.tanksGoal && this.helisKilled >= this.helisGoal && this.soldiersKilled >= this.soldiersGoal) {
            this.finishGame(
              true,
              'VICTORY — ALL TARGETS CLEARED!',
              `Eliminated ${this.tanksGoal} Tank(s), ${this.helisGoal} Helicopter(s) & ${this.soldiersGoal} Soldier(s)!`
            );
          }
        } else if (this.mode === 'tdm' && this.kills >= this.waveQuota) {
          this.finishGame(true, 'TEAM VICTORY!', `Reached ${this.waveQuota} eliminations first!`);
        } else if (this.waveKills >= this.waveQuota) this.advanceWave();
      }
    }
  }

  private pUnitHitDir(srcX: number, srcZ: number): number {
    const worldAngle = Math.atan2(srcX - this.pX, -(srcZ - this.pZ));
    return worldAngle + this.pCamYaw;
  }

  private damagePlayer(dmg: number) {
    if (this.state !== 'playing') return;
    // Cyan Armor/Shield absorbs 60% of damage before HP!
    if (this.pArmor > 0) {
      const absorb = Math.min(this.pArmor, dmg * 0.6);
      this.pArmor -= absorb;
      dmg -= absorb;
    }
    this.pHp = Math.max(0, this.pHp - dmg);
    this.damageFlash = Math.min(1, this.damageFlash + 0.62);
    this.screenShake = Math.max(this.screenShake, 0.32);
    if (this.pHp <= 0) {
      if (this.mp.getRoomCode()) {
        this.mp.sendKilled(this.lastAttackerId, this.lastAttackerName);
        this.effects.spawnBloodHit(this.pX, this.pY + 1.5, this.pZ, true);
        // Quick respawn in multiplayer!
        this.setupPlayer(this.playerUnitType, (Math.random() - 0.5) * 30, this.playerTeam === 'ally' ? 96 : -96, this.playerTeam === 'ally' ? 0 : Math.PI);
        this.cb.onBanner('RESPAWNED', `ELIMINATED BY ${this.lastAttackerName}`);
      } else {
        this.finishGame(false, 'UNIT DESTROYED', 'Your combat unit was lost in action. Regroup and redeploy.');
      }
    }
  }

  private advanceWave() {
    this.wave++; this.waveKills = 0;
    if (this.mode !== 'survival' && this.wave > 3 && !this.mp.getRoomCode()) {
      this.finishGame(true, 'VICTORY — SECTOR SECURED', `All hostile waves cleared in ${this.mapId.toUpperCase()}!`);
      return;
    }
    this.waveQuota = 6 + this.wave * 2;
    this.score += 500 * this.wave;
    this.pHp = Math.min(this.pMaxHp, this.pHp + Math.round(this.pMaxHp * 0.35));
    this.pAmmo = this.pMaxAmmo;
    this.audio.playPickup();
    this.spawnWaveEnemies(this.wave);
    this.cb.onBanner(`WAVE 0${this.wave}`, `${this.heatStars}★ HEAT LEVEL · +${500 * this.wave} BONUS`);
  }

  private finishGame(victory: boolean, title: string, sub: string, hasNextLevel = false) {
    this.state = 'ended';
    this.mouseDownL = false; this.mouseDownR = false;
    this.clearMobileInputs();
    this.releasePointerLockSafe();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try { localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore)); } catch { /* ignore */ }
    }
    this.cb.onEnd(victory, title, sub, this.score, this.kills, this.wave, this.bestScore, hasNextLevel);
    this.cb.onStateChange('ended');
  }

  private spawnPickup(x: number, z: number, kind: 'health' | 'ammo') {
    const y = this.world.getHeight(x, z) + 1.4;
    const g = new THREE.Group();
    const color = kind === 'health' ? 0x22c55e : 0xfbbf24;
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 20), new THREE.MeshBasicMaterial({ color }));
    ring.rotation.x = Math.PI / 2; g.add(ring);
    g.position.set(x, y, z); this.scene.add(g);
    this.pickups.push({ mesh: g, kind, x, y, z, life: 24 });
  }

  private updatePickups(dt: number) {
    // Check red-smoke supply airdrop pickup
    for (const ad of this.airdrops) {
      if (ad.collected) continue;
      if (Math.hypot(ad.x - this.pX, ad.z - this.pZ) < (this.playerUnitType === 'helicopter' ? 16 : 6.8)) {
        ad.collected = true;
        ad.mesh.visible = false;
        this.audio.playPickup();
        this.pHp = this.pMaxHp;
        this.pArmor = this.pMaxArmor;
        this.pReserveAmmo = 180;
        this.slot2Reserve = 48;
        this.score += 400;
        this.cb.onKillFeed({ text: 'AIRDROP LOOTED: FULL ARMOR + HP (+400)', kind: 'intel', age: 0 });
        this.cb.onRadio('CID HQ: SUPPLY DROP SECURED! ARMOR & AMMO RESTORED.');
      }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]; pk.life -= dt;
      pk.mesh.rotation.y += dt * 2.4;
      pk.mesh.position.y = pk.y + Math.sin(this.elapsed * 3.5 + i) * 0.35;
      if (Math.hypot(pk.x - this.pX, pk.z - this.pZ) < (this.playerUnitType === 'helicopter' ? 14 : 6.0)) {
        this.audio.playPickup();
        if (pk.kind === 'health') { this.pHp = Math.min(this.pMaxHp, this.pHp + Math.round(this.pMaxHp * 0.35)); this.cb.onKillFeed({ text: '+35% REPAIR', kind: 'pickup', age: 0 }); }
        else { this.pAmmo = this.pMaxAmmo; this.pReloading = false; this.airstrikeCharge = Math.min(1, this.airstrikeCharge + 0.25); this.cb.onKillFeed({ text: 'AMMO RESUPPLIED', kind: 'pickup', age: 0 }); }
        this.scene.remove(pk.mesh); this.pickups.splice(i, 1); continue;
      }
      if (pk.life <= 0) { this.scene.remove(pk.mesh); this.pickups.splice(i, 1); }
    }
  }

  private updateDirector(dt: number) {
    // Only spawn endless trickle reinforcements in SURVIVAL & ZOMBIE modes!
    // Mission / Tank / Helicopter / Soldier / BR all have EXACT LIMITED enemies so destroying them WINS!
    if (this.mode === 'survival' || this.mode === 'zombie') {
      const enemyCount = this.entities.filter((e) => e.faction !== this.playerTeam && !e.isJet).length;
      if (enemyCount < 3 + Math.floor(this.heatStars / 2)) {
        this.waveSpawnTimer -= dt;
        if (this.waveSpawnTimer <= 0) {
          this.waveSpawnTimer = 3.2;
          const kind: VehicleKind = this.mode === 'zombie' ? 'soldier_enemy' : this.heatStars >= 4 && Math.random() < 0.35 ? 'heli_attack' : Math.random() < 0.45 ? 'tank_enemy' : 'soldier_enemy';
          this.spawnUnit(kind, this.playerTeam === 'ally' ? 'enemy' : 'ally', (Math.random() - 0.5) * 140, this.playerTeam === 'ally' ? -110 : 110);
        }
      }
    }
    this.jetCooldown -= dt;
    if (this.jetCooldown <= 0) { this.jetCooldown = 22 + Math.random() * 14; this.audio.playJetFlyby(); }
  }

  private updateEntities(dt: number) {
    for (const e of this.entities) {
      e.fireCooldown -= dt; e.recoil = Math.max(0, e.recoil - dt * 4);
      if (e.isJet) {
        e.orbitAngle += dt * (e.faction === 'ally' ? 0.45 : -0.39);
        e.x = Math.cos(e.orbitAngle) * e.orbitRadius; e.z = Math.sin(e.orbitAngle) * (e.orbitRadius * 0.72);
        e.y = e.orbitHeight + Math.sin(this.elapsed * 0.7 + e.id) * 6;
        e.parts.root.position.set(e.x, e.y, e.z);
        e.parts.root.rotation.set(0.08, e.faction === 'ally' ? -e.orbitAngle : -e.orbitAngle + Math.PI, e.faction === 'ally' ? 0.48 : -0.42);
        if (Math.random() < 0.4) this.effects.spawnTrail(e.x, e.y, e.z, 0xe8edf2, 0.9);
        continue;
      }

      let targetX = e.faction !== this.playerTeam ? this.pX : 0;
      let targetY = e.faction !== this.playerTeam ? this.pY + 1.5 : 3;
      let targetZ = e.faction !== this.playerTeam ? this.pZ : -95;
      let bestDist = e.faction !== this.playerTeam ? Math.hypot(this.pX - e.x, this.pZ - e.z) : Infinity;

      for (const other of this.entities) {
        if (other.faction === e.faction || other.isJet) continue;
        const d = Math.hypot(other.x - e.x, other.z - e.z);
        if (d < bestDist) { bestDist = d; targetX = other.x; targetY = other.y + 1.4; targetZ = other.z; }
      }

      if (e.kind === 'heli_attack' || e.kind === 'heli_transport') {
        e.orbitAngle += dt * (e.kind === 'heli_attack' ? 0.35 : 0.22);
        const radius = e.kind === 'heli_attack' ? 48 : 66;
        const dx = targetX + Math.cos(e.orbitAngle + e.id) * radius - e.x;
        const dz = targetZ + Math.sin(e.orbitAngle + e.id) * radius - e.z;
        const dl = Math.hypot(dx, dz) || 1;
        e.vx += ((dx / dl) * e.speed - e.vx) * Math.min(1, dt * 2.5);
        e.vz += ((dz / dl) * e.speed - e.vz) * Math.min(1, dt * 2.5);
        e.x = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, e.x + e.vx * dt));
        e.z = Math.max(-PLAY_BOUND, Math.min(PLAY_BOUND, e.z + e.vz * dt));
        e.y += (this.world.getHeight(e.x, e.z) + (e.kind === 'heli_attack' ? 24 : 30) - e.y) * Math.min(1, dt * 2);
        e.parts.root.position.set(e.x, e.y, e.z);
        e.parts.root.rotation.set(0.14, Math.atan2(-(targetX - e.x), -(targetZ - e.z)), 0);
        if (e.parts.mainRotor) e.parts.mainRotor.rotation.y += dt * 28;
        if (e.parts.tailRotor) e.parts.tailRotor.rotation.x += dt * 38;
        if (e.kind === 'heli_transport' && e.faction !== this.playerTeam && e.dropTimer !== undefined) {
          e.dropTimer -= dt;
          if (e.dropTimer <= 0 && this.entities.filter((x) => x.kind === 'soldier_enemy').length < 10) {
            e.dropTimer = 15; this.spawnUnit('soldier_enemy', 'enemy', e.x, e.z);
          }
        }
        if (e.kind === 'heli_attack' && e.fireCooldown <= 0 && bestDist < 110) {
          if (!this.hasLineOfSight(e.x, e.y - 0.8, e.z, targetX, targetY, targetZ)) {
            e.fireCooldown = 0.6;
          } else {
            e.fireCooldown = 2.4;
            const dir = this.vTmp1.set(targetX - e.x, targetY - e.y, targetZ - e.z).normalize();
            this.spawnProjectile(e.faction, 'rocket', e.x, e.y - 0.8, e.z, dir.x * 74, dir.y * 74, dir.z * 74, e.faction === this.playerTeam ? 42 : 14, 4.5, 0.5);
          }
        }
        continue;
      }

      const dx = targetX - e.x, dz = targetZ - e.z;
      const targetYaw = Math.atan2(-dx, -dz);
      const engageRange = e.kind.includes('tank') ? 92 : e.kind === 'apc' ? 76 : 58;
      const muzzleCheck = this.vTmp2.set(e.x, e.y + 2.0, e.z);
      const losOk = this.hasLineOfSight(muzzleCheck.x, muzzleCheck.y, muzzleCheck.z, targetX, targetY, targetZ);
      const ai = evaluateBotAi({
        hpRatio: e.hp / Math.max(1, e.maxHp),
        distToTarget: bestDist,
        hasLos: losOk,
        dx,
        dz,
        engageRange,
        preferredRange: e.kind.includes('soldier') ? 26 : 38,
        strafeSign: e.id % 2 === 0 ? 1 : -1,
        isZombie: this.mode === 'zombie' && e.faction !== this.playerTeam,
      });
      let moveX = ai.moveX;
      let moveZ = ai.moveZ;
      const nextZ = e.z + moveZ * e.speed * dt;
      if (!this.world.isOnBridge(e.x, nextZ) && this.world.getRawTerrainHeight(e.x, nextZ) < WATER_LEVEL - 0.4) { moveX = -Math.sign(e.x || 1); moveZ = 0; }
      e.vx += (moveX * e.speed - e.vx) * Math.min(1, dt * 4);
      e.vz += (moveZ * e.speed - e.vz) * Math.min(1, dt * 4);
      [e.x, e.z] = this.resolveStaticCollisions(e.x + e.vx * dt, e.z + e.vz * dt, e.radius * 0.8);
      e.y = this.world.getHeight(e.x, e.z);
      const spd = Math.hypot(e.vx, e.vz);
      if (spd > 0.6) {
        let dYaw = Math.atan2(-e.vx, -e.vz) - e.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        e.yaw += dYaw * Math.min(1, dt * 4.5);
      }
      e.parts.root.position.set(e.x, e.y, e.z);
      if (!e.kind.includes('soldier')) {
        const qYaw = new THREE.Quaternion().setFromAxisAngle(this.upVec, e.yaw);
        const qSlope = new THREE.Quaternion().setFromUnitVectors(this.upVec, this.world.getNormal(e.x, e.z, this.vTmp1));
        e.parts.root.quaternion.slerp(qSlope.multiply(qYaw), Math.min(1, dt * 8));
      } else {
        e.parts.root.rotation.set(0, targetYaw, 0);
        if (spd > 0.5) {
          e.animPhase += dt * 9;
          const sw = Math.sin(e.animPhase) * 0.6;
          if (e.parts.leftLeg) e.parts.leftLeg.rotation.x = sw;
          if (e.parts.rightLeg) e.parts.rightLeg.rotation.x = -sw;
        }
      }
      if (e.parts.wheels) e.parts.wheels.forEach((wh) => (wh.rotation.x -= spd * dt * 0.55));
      if (e.parts.turret) {
        let td = targetYaw - e.turretYaw;
        while (td > Math.PI) td -= Math.PI * 2;
        while (td < -Math.PI) td += Math.PI * 2;
        e.turretYaw += td * Math.min(1, dt * 4.2);
        e.parts.turret.rotation.y = e.turretYaw - e.yaw;
      }

      if (e.kind !== 'truck' && e.fireCooldown <= 0 && bestDist < engageRange && ai.shouldFire) {
        const muzzle = this.vTmp2.set(e.x, e.y + 2.0, e.z);
        if (e.parts.muzzlePoint) e.parts.muzzlePoint.getWorldPosition(muzzle);
        // Enemies respect cover — do not fire blindly through solid walls/buildings!
        if (!this.hasLineOfSight(muzzle.x, muzzle.y, muzzle.z, targetX, targetY, targetZ)) {
          e.fireCooldown = 0.45;
        } else {
          const isTank = e.kind.includes('tank');
          e.fireCooldown = isTank ? 2.5 : e.kind === 'apc' ? 1.0 : 0.78;
          const dir = this.vTmp3.set(targetX - muzzle.x, targetY - muzzle.y, targetZ - muzzle.z).normalize();
          dir.x += (Math.random() - 0.5) * 0.05; dir.z += (Math.random() - 0.5) * 0.05; dir.normalize();
          this.effects.spawnMuzzleFlash(muzzle, dir, isTank ? 2.2 : 0.9);
          this.spawnProjectile(
            e.faction, isTank ? 'shell' : 'bullet', muzzle.x, muzzle.y, muzzle.z,
            dir.x * (isTank ? 84 : 96), dir.y * (isTank ? 84 : 96) + (isTank ? 2.2 : 0), dir.z * (isTank ? 84 : 96),
            isTank ? (e.faction === this.playerTeam ? 48 : 16) : (e.faction === this.playerTeam ? 16 : 6),
            isTank ? 5.5 : 0, isTank ? 4.0 : 1.0
          );
        }
      }
    }
  }

  private updateCamera(dt: number) {
    if (this.droneMode) {
      const fx = -Math.sin(this.pCamYaw), fz = -Math.cos(this.pCamYaw);
      const rx = Math.cos(this.pCamYaw), rz = -Math.sin(this.pCamYaw);
      const df = (this.keys.has('KeyW') || this.mobileDirs.up ? 1 : 0) - (this.keys.has('KeyS') || this.mobileDirs.down ? 1 : 0) + this.mobileJoy.y;
      const ds = (this.keys.has('KeyD') || this.mobileDirs.right ? 1 : 0) - (this.keys.has('KeyA') || this.mobileDirs.left ? 1 : 0) + this.mobileJoy.x;
      this.dronePos.x += (fx * df + rx * ds) * 42 * dt;
      this.dronePos.z += (fz * df + rz * ds) * 42 * dt;
      this.dronePos.y = Math.max(this.world.getHeight(this.dronePos.x, this.dronePos.z) + 12, 34);
      this.camera.position.lerp(this.dronePos, Math.min(1, dt * 8));
      this.camera.lookAt(this.dronePos.x + fx * 30, this.dronePos.y - 24, this.dronePos.z + fz * 30);
      return;
    }
    const targetFov = this.adsActive && this.playerUnitType === 'soldier'
      ? 28
      : this.playerUnitType === 'sportscar'
        ? (this.carCamMode === 'closeup' ? 46 : this.pBoosting ? 74 : 60 + Math.min(8, Math.hypot(this.pVx, this.pVz) * 0.16))
        : this.pBoosting ? 70 : 62;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 10));
    this.camera.updateProjectionMatrix();

    // Cinematic Multi-Angle Supercar Camera Modes (Follow, Close-Up, Front, Side)
    if (this.playerUnitType === 'sportscar') {
      const fx = -Math.sin(this.pYaw), fz = -Math.cos(this.pYaw);
      const rx = Math.cos(this.pYaw), rz = -Math.sin(this.pYaw);
      const spd = Math.hypot(this.pVx, this.pVz);
      let desired = this.vTmp1;
      let lookTarget = this.vTmp2;

      if (this.carCamMode === 'closeup') {
        desired.set(this.pX - fx * 4.4 + rx * 2.3, this.pY + 1.45, this.pZ - fz * 4.4 + rz * 2.3);
        lookTarget.set(this.pX + fx * 0.3, this.pY + 0.72, this.pZ + fz * 0.3);
      } else if (this.carCamMode === 'front') {
        desired.set(this.pX + fx * 5.2 + rx * 1.4, this.pY + 1.28, this.pZ + fz * 5.2 + rz * 1.4);
        lookTarget.set(this.pX - fx * 0.4, this.pY + 0.68, this.pZ - fz * 0.4);
      } else if (this.carCamMode === 'side') {
        desired.set(this.pX + rx * 6.0 - fx * 0.3, this.pY + 1.38, this.pZ + rz * 6.0 - fz * 0.3);
        lookTarget.set(this.pX, this.pY + 0.74, this.pZ);
      } else {
        // Silky-smooth low cinematic chase camera (uses mouse/touch orbit yaw smoothly)
        const dist = 7.4 + Math.min(2.2, spd * 0.045) + (this.pBoosting ? 0.9 : 0);
        const h = 2.45 + Math.sin(this.pCamPitch) * 2.8;
        desired.set(
          this.pX + Math.sin(this.pCamYaw) * dist,
          Math.max(this.pY + h, this.world.getHeight(this.pX + Math.sin(this.pCamYaw) * dist, this.pZ + Math.cos(this.pCamYaw) * dist) + 1.2),
          this.pZ + Math.cos(this.pCamYaw) * dist
        );
        lookTarget.set(this.pX + fx * 6.5, this.pY + 1.05, this.pZ + fz * 6.5);
      }
      this.camera.position.lerp(desired, Math.min(1, dt * (this.carCamMode === 'follow' ? 8.5 : 10)));
      this.camera.lookAt(lookTarget);
      return;
    }

    if (this.fpsView && this.playerUnitType === 'soldier') {
      const eyeY = this.pY + (this.crouching ? 1.8 : 2.5);
      this.camera.position.set(this.pX, eyeY, this.pZ);
      this.camera.lookAt(
        this.pX - Math.sin(this.pCamYaw) * 40,
        eyeY - Math.sin(this.pCamPitch) * 32,
        this.pZ - Math.cos(this.pCamYaw) * 40
      );
      if (this.playerParts) this.playerParts.root.visible = false;
      return;
    }
    if (this.playerParts) this.playerParts.root.visible = true;

    let dist = 16, height = 6.2, shoulder = 0;
    if (this.playerUnitType === 'helicopter') { dist = this.pBoosting ? 24 : 20; height = 7.5; }
    else if (this.playerUnitType === 'soldier') { dist = this.adsActive ? 2.4 : 7.6; height = this.crouching ? 2.3 : 3.1; shoulder = 1.2 * this.pShoulderSide; }
    else if (this.playerUnitType === 'bike') { dist = 9.2; height = 3.8; }
    else if (this.playerUnitType === 'truck') { dist = 15; height = 5.4; }

    let cx = this.pX + Math.sin(this.pCamYaw) * Math.cos(this.pCamPitch) * dist + Math.cos(this.pCamYaw) * shoulder;
    let cz = this.pZ + Math.cos(this.pCamYaw) * Math.cos(this.pCamPitch) * dist - Math.sin(this.pCamYaw) * shoulder;
    let cy = this.pY + Math.sin(this.pCamPitch) * dist + height;
    cy = Math.max(cy, this.world.getHeight(cx, cz) + 2.2);
    if (this.screenShake > 0.01) { cx += (Math.random() - 0.5) * this.screenShake * 1.4; cy += (Math.random() - 0.5) * this.screenShake * 1.1; }
    this.camera.position.lerp(this.vTmp1.set(cx, cy, cz), Math.min(1, dt * 14));
    this.camera.lookAt(
      this.pX - Math.sin(this.pCamYaw) * 42 + Math.cos(this.pCamYaw) * shoulder * 0.4,
      this.pY + (this.playerUnitType === 'soldier' ? 2.5 : 2.8) - Math.sin(this.pCamPitch) * 18,
      this.pZ - Math.cos(this.pCamYaw) * 42 - Math.sin(this.pCamYaw) * shoulder * 0.4
    );
  }

  private emitHud() {
    const blips: MinimapBlip[] = [];
    this.entities.forEach((e) => {
      if (e.isJet) blips.push({ x: e.x, z: e.z, kind: 'jet' });
      else if (e.faction === this.playerTeam) blips.push({ x: e.x, z: e.z, kind: 'ally' });
      else blips.push({ x: e.x, z: e.z, kind: e.isAir ? 'enemy_air' : 'enemy_ground' });
    });
    this.parkedVehicles.forEach((v) => blips.push({ x: v.x, z: v.z, kind: 'parked' }));
    this.civCars.forEach((c) => blips.push({ x: c.x, z: c.z, kind: 'civ' }));
    this.intelProps.forEach((ip) => { if (!ip.collected && ip.stepOrder === this.currentClueIndex) blips.push({ x: ip.x, z: ip.z, kind: ip.kind }); });
    this.remotePlayers.forEach((rp) => blips.push({ x: rp.x, z: rp.z, kind: rp.team === this.playerTeam ? 'remote_ally' : 'remote_enemy' }));
    this.world.destructibles.forEach((d) => { if (!d.destroyed && d.isObjective) blips.push({ x: d.x, z: d.z, kind: 'objective' }); });
    this.pickups.forEach((pk) => blips.push({ x: pk.x, z: pk.z, kind: 'pickup' }));

    // Project 3D nametags for remote friends + damaged nearby enemies
    const tags: ScreenTag[] = [];
    const proj = (wx: number, wy: number, wz: number) => {
      const v = this.vTmp1.set(wx, wy, wz).project(this.camera);
      if (v.z < 0 || v.z > 1) return null;
      const vp = getGameViewport();
      return { sx: (v.x * 0.5 + 0.5) * vp.w, sy: (-v.y * 0.5 + 0.5) * vp.h };
    };
    this.remotePlayers.forEach((rp) => {
      const pt = proj(rp.x, rp.y + (rp.unitType === 'soldier' ? 3.5 : 4.8), rp.z);
      if (pt) tags.push({ screenX: pt.sx, screenY: pt.sy, label: rp.name, hpRatio: rp.hp / rp.maxHp, color: rp.team === this.playerTeam ? '#22d3ee' : '#fb7185' });
    });
    this.entities.forEach((e) => {
      if (e.faction === this.playerTeam || e.hp >= e.maxHp || e.isJet) return;
      if (Math.hypot(e.x - this.pX, e.z - this.pZ) > 95) return;
      const pt = proj(e.x, e.y + e.height + 1.4, e.z);
      if (pt) tags.push({ screenX: pt.sx, screenY: pt.sy, label: e.kind.replace('_', ' ').toUpperCase(), hpRatio: e.hp / e.maxHp, color: '#ef4444' });
    });
    // Floating 3D labels above nearby parked vehicles (Tank Bay, Helipad, Boat, Bike, Supercar!)
    for (const v of this.parkedVehicles) {
      const d = Math.round(Math.hypot(v.x - this.pX, v.z - this.pZ));
      if (d > 75) continue;
      const pt = proj(v.x, v.y + (v.unitType === 'helicopter' ? 5.2 : 4.2), v.z);
      if (pt) {
        const tag = v.unitType === 'helicopter' ? 'HELIPAD · HELI' : v.unitType === 'tank' ? 'TANK BAY · TANK' : v.name;
        tags.push({
          screenX: pt.sx, screenY: pt.sy,
          label: `[G] ${tag} · ${d}m`,
          hpRatio: v.hp / v.maxHp,
          color: v.unitType === 'helicopter' ? '#38bdf8' : v.unitType === 'tank' ? '#fbbf24' : '#c084fc',
        });
      }
    }
    // Live 3D Waypoint markers for CURRENT sequential clue + Hidden Target!
    let nextStepText = 'DEFEAT ENEMIES — HIDE BEHIND WALLS FOR COVER';
    let closestIntel: { x: number; z: number; dist: number; kind: string; hint: string } | null = null;
    for (const ip of this.intelProps) {
      if (ip.collected || ip.stepOrder !== this.currentClueIndex) continue;
      const d = Math.round(Math.hypot(ip.x - this.pX, ip.z - this.pZ));
      const pt = proj(ip.x, ip.y + 4.4, ip.z);
      if (pt) {
        tags.push({
          screenX: pt.sx, screenY: pt.sy,
          label: `${ip.kind === 'intel' ? `▼ CLUE ${this.currentClueIndex + 1}` : '▼ RESCUE AGENT'} · ${d}m`,
          hpRatio: 1,
          color: ip.kind === 'intel' ? '#facc15' : '#34d399',
        });
      }
      closestIntel = { x: ip.x, z: ip.z, dist: d, kind: ip.kind, hint: ip.hint };
    }
    if (this.hiddenTargetId !== null) {
      const boss = this.entities.find((e) => e.id === this.hiddenTargetId);
      if (boss) {
        const bd = Math.round(Math.hypot(boss.x - this.pX, boss.z - this.pZ));
        const bpt = proj(boss.x, boss.y + 4.6, boss.z);
        if (bpt) {
          tags.push({ screenX: bpt.sx, screenY: bpt.sy, label: `▼ HIDDEN TARGET · ${bd}m`, hpRatio: boss.hp / boss.maxHp, color: '#ff3333' });
        }
        nextStepText = `FIND & SHOOT HIDDEN TARGET (${bd}m) — USE COVER!`;
      }
    }
    for (const rd of this.world.destructibles) {
      if (rd.destroyed || !rd.isObjective) continue;
      const d = Math.round(Math.hypot(rd.x - this.pX, rd.z - this.pZ));
      const pt = proj(rd.x, rd.y + 8.5, rd.z);
      if (pt && (this.mode === 'campaign' || d < 160)) {
        tags.push({ screenX: pt.sx, screenY: pt.sy, label: `▼ RADAR · ${d}m`, hpRatio: rd.hp / rd.maxHp, color: '#fb923c' });
      }
    }

    const aliveEnemies = this.entities.filter((e) => e.faction !== this.playerTeam && !e.isJet).length;
    if (this.parachuting) {
      nextStepText = 'STEP 1: STEER WITH [WASD] & LAND SAFELY';
    } else if (this.safeZone?.playerOutside) {
      nextStepText = '⚠ RUN INSIDE THE BLUE SAFE ZONE CIRCLE!';
    } else if (this.mode === 'br') {
      nextStepText = `LAST MAN STANDING: ELIMINATE ${aliveEnemies} RIVAL(S) · [M] MAP`;
    } else if (this.mode === 'training') {
      nextStepText = 'PRACTICE: [1-5] GUNS · [G] VEHICLES · [O] DRONE';
    } else if (this.mode === 'zombie') {
      nextStepText = `ZOMBIES INCOMING (${aliveEnemies}) — USE SHOTGUN [4] OR SMG [3]!`;
    } else if (this.mode === 'campaign' && this.activeLevel) {
      if (this.hiddenTargetId !== null) {
        const boss = this.entities.find((e) => e.id === this.hiddenTargetId);
        const bd = boss ? Math.round(Math.hypot(boss.x - this.pX, boss.z - this.pZ)) : 0;
        nextStepText = `🎯 FIND & SHOOT HIDDEN TARGET (${bd}m)!`;
      } else if (closestIntel) {
        nextStepText = `CLUE ${this.currentClueIndex + 1}/${this.intelProps.length}: ${closestIntel.kind === 'intel' ? 'REACH YELLOW CASE' : 'RESCUE INFORMANT'} (${closestIntel.dist}m)`;
      } else if (this.radarsDestroyed < this.activeLevel.radarTarget) {
        nextStepText = `DESTROY ORANGE RADAR TOWER (${this.radarsDestroyed}/${this.activeLevel.radarTarget})`;
      } else {
        nextStepText = `FINAL STEP: DEFEAT ENEMIES (${Math.min(this.kills, this.activeLevel.killTarget)}/${this.activeLevel.killTarget})`;
      }
    } else if (this.playerUnitType === 'soldier') {
      nextStepText = `DEFEAT ENEMIES (${aliveEnemies} LEFT) · [G] DRIVE VEHICLE · [F1] GUIDE`;
    }

    const isHeli = this.playerUnitType === 'helicopter';
    const agl = Math.round(Math.max(0, this.pY - this.world.getHeight(this.pX, this.pZ)));
    const challenges = this.getCampaignChallenges();
    const doneChallenges = challenges.filter((c) => c.done).length;
    const compassDeg = Math.round(((-this.pCamYaw * 180) / Math.PI) % 360 + 360) % 360;
    const squadColors = ['#38bdf8', '#facc15', '#4ade80', '#c084fc'];
    const allies = this.entities.filter((e) => e.faction === this.playerTeam && !e.isJet).slice(0, 3);
    const squad = [
      { idx: 1, name: this.mp.getRoomCode() ? 'YOU' : 'VIKRAM (YOU)', hpRatio: this.pHp / this.pMaxHp, color: squadColors[0] },
      ...allies.map((a, i) => ({ idx: i + 2, name: a.kind.replace('_ally', '').toUpperCase(), hpRatio: a.hp / a.maxHp, color: squadColors[(i + 1) % 4] })),
    ];

    const curDef = getWeaponBySlot(this.activeWeaponSlot);
    const snap: HudSnapshot = {
      mode: this.mode,
      levelNumber: this.currentLevelNum,
      levelTitle: this.activeLevel?.title || '',
      mapId: this.mapId,
      unitType: this.playerUnitType,
      unitName: this.getUnitDisplayName(this.playerUnitType),
      hp: Math.ceil(this.pHp),
      maxHp: this.pMaxHp,
      armor: this.pArmor,
      maxArmor: this.pMaxArmor,
      aliveCount: aliveEnemies + 1,
      speedKmh: Math.round(Math.hypot(this.pVx, this.pVz) * 3.6),
      altitude: agl,
      ammo: this.playerUnitType === 'soldier' ? this.weaponAmmo[this.activeWeaponSlot - 1] : this.pAmmo,
      maxAmmo: this.playerUnitType === 'soldier' ? curDef.magSize : this.pMaxAmmo,
      reserveAmmo: this.playerUnitType === 'soldier' ? this.weaponReserve[this.activeWeaponSlot - 1] : this.pReserveAmmo,
      activeSlot: this.activeSlot,
      slot2Ammo: this.weaponAmmo[1],
      slot2Reserve: this.weaponReserve[1],
      reloading: this.pReloading,
      reloadProgress: this.pReloading ? 1 - this.pReloadTimer / this.pReloadDuration : 1,
      w1Name: this.playerUnitType === 'tank' ? '120MM CANNON' : this.playerUnitType === 'apc' ? '30MM AUTOCANNON' : isHeli ? 'HYDRA ROCKETS' : this.playerUnitType === 'truck' || this.playerUnitType === 'bike' ? 'RIDE VEHICLE' : curDef.name,
      w2Name: this.playerUnitType === 'soldier' ? 'M24 SNIPER (2)' : this.playerUnitType === 'tank' ? 'COAX MG (RMB)' : isHeli ? '30MM CHAIN (LMB)' : 'AIRSTRIKE (F)',
      w2Text: this.playerUnitType === 'tank' || isHeli ? '∞' : this.airstrikeCharge >= 1 ? 'RDY' : `${Math.round(this.airstrikeCharge * 100)}%`,
      grenades: this.grenades,
      medkits: this.medkits,
      activeWeaponName: curDef.name,
      activeWeaponRarity: RARITY_COLORS[curDef.rarity],
      prone: this.prone,
      sliding: this.sliding,
      swimming: this.swimming,
      parachuting: this.parachuting,
      fps: this.fps,
      weather: this.weather,
      graphics: this.graphics,
      safeZone: this.safeZone,
      secondaryLabel: isHeli ? 'ALTITUDE' : 'AIRSTRIKE',
      secondaryValue: isHeli ? Math.min(1, agl / 65) : this.airstrikeCharge,
      secondaryText: isHeli ? `${agl}M` : this.airstrikeCharge >= 1 ? 'F' : `${Math.round(this.airstrikeCharge * 100)}%`,
      score: this.score,
      kills: this.kills,
      wave: this.wave,
      heatStars: this.heatStars,
      elapsedSec: this.modeElapsed,
      combo: this.combo,
      compassDeg,
      fpsView: this.fpsView,
      adsActive: this.adsActive && this.playerUnitType === 'soldier',
      crouching: this.crouching,
      autoShoot: this.autoShoot,
      squad,
      objectiveText:
        this.mode === 'br'
          ? `Survive — ${aliveEnemies} Rival(s) Left`
          : this.mode === 'campaign' && this.activeLevel
            ? `${this.activeLevel.title} (${doneChallenges}/${challenges.length})`
            : this.mode === 'tank' || this.mode === 'helicopter' || this.mode === 'soldier'
              ? `Destroy All Targets (${doneChallenges}/${challenges.length})`
              : this.mode === 'tdm'
                ? `TDM: First to ${this.waveQuota} Kills (${this.kills}/${this.waveQuota})`
                : this.mode === 'training'
                  ? `Training Ground — Free Practice`
                  : this.mp.getRoomCode()
                    ? `MP Room ${this.mp.getRoomCode()} · Wave ${this.wave}`
                    : `Survive Wave ${this.wave} (${this.waveKills}/${this.waveQuota})`,
      objectiveProgress:
        this.mode === 'br'
          ? Math.min(1, this.kills / Math.max(1, this.kills + aliveEnemies))
          : this.mode === 'tdm'
            ? Math.min(1, this.kills / Math.max(1, this.waveQuota))
            : challenges.length > 0
              ? doneChallenges / challenges.length
              : Math.min(1, this.waveKills / Math.max(1, this.waveQuota)),
      nextStepText,
      challenges,
      envTime: this.envTime,
      muted: this.audio.isMuted(),
      hitmarkerAlpha: this.hitmarkerAlpha,
      damageFlash: this.damageFlash,
      damageDirAngle: this.damageDirAngle,
      fuel: Math.round(this.pFuel),
      xp: this.pXp,
      rankTitle: rankFromXp(this.pXp),
      boosting: this.pBoosting,
      enterPrompt: this.getNearestEnterPrompt(),
      mpConnected: this.mp.isConnected(),
      mpRoom: this.mp.getRoomCode(),
      mpPlayerCount: this.mp.getPlayers().length,
      mpPing: this.mp.getPing(),
      civiliansHarmed: this.civiliansHarmed,
    };
    this.cb.onHudUpdate(snap, blips, tags, this.pX, this.pZ, this.pCamYaw);
  }
}
