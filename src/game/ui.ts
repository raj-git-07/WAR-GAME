import {
  BattlefieldId,
  EnvTime,
  Faction,
  GameMode,
  HudSnapshot,
  KillFeedEntry,
  MinimapBlip,
  MpPlayerMeta,
  PlayerUnitType,
  ScreenTag,
} from '../types';
import { getGameViewport, toGameDelta } from './viewport';
import { riverCenterZ, WORLD_SIZE } from './world';

const CONTROLS_BY_UNIT: Record<PlayerUnitType, string> = {
  tank: '<b>WASD</b> Drive · <b>LMB/Space</b> Cannon · <b>RMB</b> Zoom · <b>G</b> Exit · <b>F</b> Strike',
  helicopter: '<b>WASD</b> Fly · <b>Shift</b> Boost · <b>Q/E</b> Alt · <b>LMB</b> MG · <b>Space</b> Rockets · <b>G</b> Exit',
  soldier: '<b>WASD</b> Move · <b>1/2</b> Guns · <b>RMB</b> Scope · <b>C</b> Crouch · <b>B</b> FPS · <b>G</b> Vehicle',
  apc: '<b>WASD</b> Drive · <b>LMB</b> Autocannon · <b>G</b> Exit · <b>R</b> Reload · <b>F</b> Strike',
  truck: '<b>WASD</b> Drive · <b>Shift</b> Turbo · <b>G</b> Exit · <b>T</b> Chat',
  bike: '<b>WASD</b> Ride · <b>Shift</b> Wheelie Boost · <b>G</b> Dismount · <b>T</b> Chat',
  sportscar: '<b>WASD</b> Drive · <b>Shift</b> Nitro Turbo (195 KM/H!) · <b>V</b> Camera · <b>G</b> Exit · <b>KIT</b> Customize',
  boat: '<b>WASD</b> Pilot Boat · <b>Shift</b> Full Throttle · <b>G</b> Exit · <b>M</b> Map',
};

const MODE_LABELS: Record<GameMode, string> = {
  tank: 'TANK BATTLE',
  helicopter: 'HELICOPTER COMBAT',
  soldier: 'SOLDIER COMBAT',
  survival: 'SURVIVAL MODE',
  campaign: 'CID CAMPAIGN',
  br: 'BATTLE ROYALE',
  tdm: 'TEAM DEATHMATCH',
  zombie: 'ZOMBIE SURVIVAL',
  training: 'TRAINING GROUND',
};

const MAP_LABELS: Record<BattlefieldId, string> = {
  monsoon: 'MONSOON',
  desert: 'DESERT',
  urban: 'GTA CITY',
  midnight: 'MIDNIGHT',
};

export interface UiHandlers {
  onSelectMap: (mapId: BattlefieldId) => void;
  onSelectLevel: (levelNum: number) => void;
  onDeployCampaign: (levelNum: number) => void;
  onNextLevel: () => void;
  onDeploy: (mode: GameMode, mapId: BattlefieldId) => void;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onToggleEnv: () => EnvTime;
  onToggleMute: () => boolean;
  onPause: () => void;
  onSwitchUnit: (unit: PlayerUnitType) => void;
  onMpCreate: (name: string, team: Faction, mode: GameMode, mapId: BattlefieldId) => void;
  onMpJoin: (code: string, name: string, team: Faction) => void;
  onMpLeave: () => void;
  onChatSend: (text: string) => void;
  onToggleAutoShoot: () => boolean;
  onToggleFps: () => boolean;
  onToggleCrouch: () => void;
  onToggleAds: () => void;
  onSelectWeaponSlot: (slot: number) => void;
  onTriggerJump: () => void;
  onTriggerReload: () => void;
  onFireHold: (down: boolean) => void;
  onDeployBR: () => void;
  onDeploySpecial: (m: 'tdm' | 'zombie' | 'training') => void;
  onCycleGraphics: () => string;
  onCycleWeather: () => string;
  onCycleDifficulty: () => string;
  onToggleProne: () => void;
  onThrowGrenade: () => void;
  onVolumeChange: (v: number) => void;
  onToggleVehicle: () => void;
  onMobileDir: (dir: 'up' | 'down' | 'left' | 'right', down: boolean) => void;
  onMobileJoystick: (x: number, y: number) => void;
  onMobileSprint: (on: boolean) => void;
  onMobileAlt: (dir: 'up' | 'down', down: boolean) => void;
  onMobileAltFire: (down: boolean) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onMedkit: () => void;
  onStrikeOrZip: () => void;
  onToggleDrone: () => void;
}

export class GameUI {
  private selectedMode: GameMode = 'tank';
  private selectedMap: BattlefieldId = 'monsoon';
  private selectedLevel = 1;
  private unlockedLevel = 1;
  private selectedTeam: Faction = 'ally';
  private minimapCtx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement;
  private nametagCanvas: HTMLCanvasElement;
  private nametagCtx: CanvasRenderingContext2D;
  private radioTimeout: number | null = null;
  private bannerTimeout: number | null = null;
  private killFeedEl: HTMLElement;
  private chatOpen = false;
  private fullMapOpen = false;
  private guideOpen = false;
  private mobileUiEnabled = false;
  private moveMode: 'dpad' | 'joy' = 'dpad';
  private mobileSprintOn = false;
  private requestLandscapeFn: ((enableCssFallback: boolean, showHint: boolean) => Promise<void>) | null = null;
  private fullMapCanvas: HTMLCanvasElement;
  private fullMapCtx: CanvasRenderingContext2D;

  // Cached elements
  private menuOverlay = document.getElementById('menu-overlay')!;
  private mpOverlay = document.getElementById('mp-overlay')!;
  private pauseOverlay = document.getElementById('pause-overlay')!;
  private endOverlay = document.getElementById('end-overlay')!;
  private hud = document.getElementById('hud')!;
  private reticle = document.getElementById('reticle')!;
  private hitmarker = document.getElementById('hitmarker')!;
  private reticleSub = document.getElementById('reticle-sub')!;
  private damageVig = document.getElementById('damage-vignette')!;
  private boostVig = document.getElementById('boost-vignette')!;
  private controlsStrip = document.getElementById('controls-strip')!;
  private survivalSwitcher = document.getElementById('survival-switcher')!;
  private enterPrompt = document.getElementById('enter-prompt')!;
  private chatBox = document.getElementById('chat-box')!;
  private chatInput = document.getElementById('chat-input') as HTMLInputElement;
  private lastUnitType: PlayerUnitType | null = null;

  constructor(private handlers: UiHandlers, bestScore: number, envTime: EnvTime) {
    this.minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    this.nametagCanvas = document.getElementById('nametag-canvas') as HTMLCanvasElement;
    this.nametagCtx = this.nametagCanvas.getContext('2d')!;
    this.fullMapCanvas = document.getElementById('fullmap-canvas') as HTMLCanvasElement;
    this.fullMapCtx = this.fullMapCanvas.getContext('2d')!;
    this.killFeedEl = document.getElementById('kill-feed')!;

    this.resizeNametagCanvas();
    window.addEventListener('resize', () => this.resizeNametagCanvas());

    this.setBestScore(bestScore);
    this.setEnvDisplay(envTime);

    // Map selector chips
    const mapChips = document.querySelectorAll<HTMLButtonElement>('.map-chip');
    mapChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        mapChips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        this.selectedMap = (chip.dataset.map as BattlefieldId) || 'monsoon';
        this.handlers.onSelectMap(this.selectedMap);
      });
    });

    // Mode card selection
    const cards = document.querySelectorAll<HTMLButtonElement>('.mode-card');
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        cards.forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedMode = (card.dataset.mode as GameMode) || 'tank';
      });
    });

    // CID Campaign level selector chips
    const levelChips = document.querySelectorAll<HTMLButtonElement>('.level-chip');
    levelChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const num = Number(chip.dataset.level || '1');
        if (num > this.unlockedLevel) return;
        this.selectedLevel = num;
        levelChips.forEach((c) => c.classList.toggle('active', Number(c.dataset.level) === num));
        document.getElementById('btn-lvl-num')!.textContent = String(num);
        this.handlers.onSelectLevel(num);
      });
    });

    // Auto-fade cinematic intro after 4.0s or immediately on click
    const intro = document.getElementById('intro-overlay');
    const dismissIntro = () => {
      if (!intro || intro.classList.contains('fade-out')) return;
      intro.classList.add('fade-out');
      setTimeout(() => intro.remove(), 650);
    };
    document.getElementById('btn-skip-intro')?.addEventListener('click', dismissIntro);
    setTimeout(dismissIntro, 4000);

    // Master volume slider in Pause modal
    document.getElementById('pause-volume')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.handlers.onVolumeChange(val);
    });

    // Main menu actions (on mobile portrait, automatically attempt horizontal fullscreen)
    const maybeAutoHorizontal = () => {
      if (this.mobileUiEnabled && window.innerHeight > window.innerWidth && !document.body.classList.contains('portrait-dismissed')) {
        void this.requestLandscapeFn?.(true, false);
      }
    };
    document.getElementById('btn-deploy-br')!.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.handlers.onDeployBR();
    });
    document.getElementById('btn-mode-tdm')?.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.handlers.onDeploySpecial('tdm');
    });
    document.getElementById('btn-mode-zombie')?.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.handlers.onDeploySpecial('zombie');
    });
    document.getElementById('btn-mode-training')?.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.handlers.onDeploySpecial('training');
    });
    document.getElementById('btn-menu-graphics')!.addEventListener('click', () => {
      document.getElementById('menu-graphics-label')!.textContent = `GRAPHICS: ${this.handlers.onCycleGraphics().toUpperCase()}`;
    });
    document.getElementById('btn-menu-weather')!.addEventListener('click', () => {
      document.getElementById('menu-weather-label')!.textContent = `WEATHER: ${this.handlers.onCycleWeather().toUpperCase()}`;
    });
    document.getElementById('btn-menu-diff')!.addEventListener('click', () => {
      document.getElementById('menu-diff-label')!.textContent = `AI: ${this.handlers.onCycleDifficulty().toUpperCase()}`;
    });
    document.getElementById('btn-close-map')!.addEventListener('click', () => this.toggleFullMap());
    document.getElementById('btn-open-guide')?.addEventListener('click', () => this.toggleGuide());
    document.getElementById('btn-hud-guide')?.addEventListener('click', () => this.toggleGuide());
    document.getElementById('btn-close-guide')?.addEventListener('click', () => this.toggleGuide());
    document.getElementById('btn-deploy-campaign')!.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.handlers.onDeployCampaign(this.selectedLevel);
    });
    document.getElementById('btn-deploy')!.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.handlers.onDeploy(this.selectedMode, this.selectedMap);
    });
    document.getElementById('btn-open-mp')!.addEventListener('click', () => {
      this.mpOverlay.classList.remove('hidden');
    });
    document.getElementById('btn-mp-close')!.addEventListener('click', () => {
      this.mpOverlay.classList.add('hidden');
    });
    document.getElementById('btn-menu-env')!.addEventListener('click', () => {
      this.setEnvDisplay(this.handlers.onToggleEnv());
    });
    document.getElementById('btn-menu-audio')!.addEventListener('click', () => {
      this.setAudioDisplay(this.handlers.onToggleMute());
    });

    // Multiplayer Lobby Actions
    const teamAllyBtn = document.getElementById('mp-team-ally')!;
    const teamEnemyBtn = document.getElementById('mp-team-enemy')!;
    teamAllyBtn.addEventListener('click', () => {
      this.selectedTeam = 'ally';
      teamAllyBtn.classList.add('active');
      teamEnemyBtn.classList.remove('active');
    });
    teamEnemyBtn.addEventListener('click', () => {
      this.selectedTeam = 'enemy';
      teamEnemyBtn.classList.add('active');
      teamAllyBtn.classList.remove('active');
    });

    const getCallsign = () => (document.getElementById('mp-callsign') as HTMLInputElement).value.trim() || 'SOLDIER';

    document.getElementById('btn-mp-create')!.addEventListener('click', () => {
      this.setMpStatus('Creating room...');
      this.handlers.onMpCreate(getCallsign(), this.selectedTeam, this.selectedMode, this.selectedMap);
    });
    document.getElementById('btn-mp-join')!.addEventListener('click', () => {
      const code = (document.getElementById('mp-code-input') as HTMLInputElement).value.trim().toUpperCase();
      if (code.length < 4) {
        this.setMpStatus('Enter a valid 4-letter room code.');
        return;
      }
      this.setMpStatus(`Joining ${code}...`);
      this.handlers.onMpJoin(code, getCallsign(), this.selectedTeam);
    });
    document.getElementById('btn-mp-leave')!.addEventListener('click', () => {
      this.handlers.onMpLeave();
    });
    document.getElementById('btn-mp-launch')!.addEventListener('click', () => {
      maybeAutoHorizontal();
      this.mpOverlay.classList.add('hidden');
      this.handlers.onDeploy(this.selectedMode, this.selectedMap);
    });
    document.getElementById('btn-mp-copy')!.addEventListener('click', () => {
      const code = document.getElementById('mp-active-code')!.textContent || '';
      const url = `${location.origin}${location.pathname}?room=${code}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      this.setMpStatus(`Copied invite link for room ${code}!`);
    });

    // Auto-open MP modal if ?room=XXXX is in URL
    const params = new URLSearchParams(location.search);
    const inviteRoom = params.get('room');
    if (inviteRoom) {
      (document.getElementById('mp-code-input') as HTMLInputElement).value = inviteRoom.toUpperCase();
      this.mpOverlay.classList.remove('hidden');
    }

    // Chat input handler
    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = this.chatInput.value.trim();
        if (text) this.handlers.onChatSend(text);
        this.closeChat();
      } else if (e.key === 'Escape') {
        this.closeChat();
      }
    });

    // HUD top-right actions
    document.getElementById('btn-hud-daynight')!.addEventListener('click', () => {
      this.setEnvDisplay(this.handlers.onToggleEnv());
    });
    document.getElementById('btn-hud-audio')!.addEventListener('click', () => {
      this.setAudioDisplay(this.handlers.onToggleMute());
    });
    document.getElementById('btn-hud-pause')!.addEventListener('click', () => {
      this.handlers.onPause();
    });

    // Survival unit buttons
    document.querySelectorAll<HTMLButtonElement>('.unit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = btn.dataset.unit as PlayerUnitType;
        if (u) this.handlers.onSwitchUnit(u);
      });
    });

    // Pause / End modals
    document.getElementById('btn-resume')!.addEventListener('click', () => this.handlers.onResume());
    document.getElementById('btn-restart')!.addEventListener('click', () => this.handlers.onRestart());
    document.getElementById('btn-menu')!.addEventListener('click', () => this.handlers.onMenu());
    document.getElementById('btn-end-next')!.addEventListener('click', () => this.handlers.onNextLevel());
    document.getElementById('btn-end-retry')!.addEventListener('click', () => this.handlers.onRestart());
    document.getElementById('btn-end-menu')!.addEventListener('click', () => this.handlers.onMenu());

    // PUBG / Free Fire style interactive action buttons
    const autoBtn = document.getElementById('btn-autoshoot')!;
    autoBtn.addEventListener('click', () => {
      const on = this.handlers.onToggleAutoShoot();
      autoBtn.classList.toggle('active', on);
      document.getElementById('autoshoot-lbl')!.textContent = on ? 'AUTO: ON' : 'AUTO: OFF';
    });
    const fpsBtn = document.getElementById('btn-fps-toggle')!;
    fpsBtn.addEventListener('click', () => {
      const isFps = this.handlers.onToggleFps();
      fpsBtn.textContent = isFps ? 'FPS' : 'TPP';
      fpsBtn.classList.toggle('active', isFps);
    });
    document.getElementById('btn-ads')!.addEventListener('click', () => this.handlers.onToggleAds());
    this.enterPrompt.addEventListener('click', () => this.handlers.onToggleVehicle());
    document.getElementById('btn-prone')!.addEventListener('click', () => this.handlers.onToggleProne());
    document.getElementById('btn-grenade')!.addEventListener('click', () => this.handlers.onThrowGrenade());
    document.getElementById('btn-crouch')!.addEventListener('click', () => this.handlers.onToggleCrouch());
    document.getElementById('btn-jump')!.addEventListener('click', () => this.handlers.onTriggerJump());
    document.getElementById('btn-reload')!.addEventListener('click', () => this.handlers.onTriggerReload());
    document.getElementById('slot-btn-1')!.addEventListener('click', () => this.handlers.onSelectWeaponSlot(1));
    document.getElementById('slot-btn-2')!.addEventListener('click', () => this.handlers.onSelectWeaponSlot(2));
    document.querySelectorAll<HTMLButtonElement>('.wp-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number(btn.dataset.slot || '1');
        document.querySelectorAll('.wp-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.handlers.onSelectWeaponSlot(s);
      });
    });

    for (const id of ['btn-fire-left', 'btn-fire-right']) {
      const b = document.getElementById(id)!;
      let firePid: number | null = null;
      let lastX = 0;
      let lastY = 0;
      const endFire = (ev?: PointerEvent) => {
        if (ev && firePid !== null && ev.pointerId !== firePid) return;
        firePid = null;
        b.classList.remove('active');
        this.handlers.onFireHold(false);
      };
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        firePid = e.pointerId;
        lastX = e.clientX;
        lastY = e.clientY;
        try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        b.classList.add('active');
        this.handlers.onFireHold(true);
      });
      b.addEventListener('pointermove', (e) => {
        if (id === 'btn-fire-right' && firePid === e.pointerId) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          lastX = e.clientX;
          lastY = e.clientY;
          this.handlers.onMobileLook(dx, dy);
        }
      });
      b.addEventListener('pointerup', endFire);
      b.addEventListener('pointercancel', endFire);
      b.addEventListener('lostpointercapture', endFire);
    }

    this.initMobileControls();
  }

  private initMobileControls() {
    const saved = (() => {
      try { return localStorage.getItem('ot_mobile_ui'); } catch { return null; }
    })();
    const autoTouch =
      ('ontouchstart' in window) ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches === true ||
      window.innerWidth <= 960;
    this.setMobileUiEnabled(saved !== null ? saved === '1' : autoTouch, false);

    // Top-right HUD toggle button so any user can toggle mobile buttons on/off
    document.getElementById('btn-hud-touch')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setMobileUiEnabled(!this.mobileUiEnabled, true);
    });

    // D-Pad / Joystick mode switch
    const moveModeBtn = document.getElementById('btn-move-mode');
    const dpadEl = document.getElementById('mobile-dpad')!;
    const joyEl = document.getElementById('mobile-joystick')!;
    const joyKnob = document.getElementById('mobile-joy-knob')!;

    moveModeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.moveMode = this.moveMode === 'dpad' ? 'joy' : 'dpad';
      moveModeBtn.textContent = this.moveMode === 'dpad' ? 'D-PAD' : 'JOY';
      dpadEl.classList.toggle('hidden', this.moveMode !== 'dpad');
      joyEl.classList.toggle('hidden', this.moveMode !== 'joy');
      this.resetMobileControls();
    });

    // Sprint / Turbo toggle button
    const sprintBtn = document.getElementById('btn-mob-sprint');
    sprintBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.mobileSprintOn = !this.mobileSprintOn;
      sprintBtn.classList.toggle('active', this.mobileSprintOn);
      this.handlers.onMobileSprint(this.mobileSprintOn);
    });

    // D-Pad directional buttons with multi-touch & thumb sliding across directions!
    const dirs: ('up' | 'down' | 'left' | 'right')[] = ['up', 'down', 'left', 'right'];
    const activePointers = new Map<number, Set<'up' | 'down' | 'left' | 'right'>>();
    const dpadButtons = dpadEl.querySelectorAll<HTMLButtonElement>('.dpad-btn[data-dir]');
    const syncDpad = () => {
      const pressed = new Set<'up' | 'down' | 'left' | 'right'>();
      activePointers.forEach((s) => s.forEach((d) => pressed.add(d)));
      dirs.forEach((d) => {
        const isDown = pressed.has(d);
        this.handlers.onMobileDir(d, isDown);
        dpadEl.querySelector(`.dpad-${d}`)?.classList.toggle('pressed', isDown);
      });
    };
    const dirsAtPoint = (clientX: number, clientY: number): Set<'up' | 'down' | 'left' | 'right'> => {
      const rect = dpadEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const { dx, dy } = toGameDelta(clientX - cx, clientY - cy);
      const r = Math.min(rect.width, rect.height) * 0.16;
      const set = new Set<'up' | 'down' | 'left' | 'right'>();
      if (dy < -r) set.add('up');
      if (dy > r) set.add('down');
      if (dx < -r) set.add('left');
      if (dx > r) set.add('right');
      return set;
    };
    const releaseDpad = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      syncDpad();
    };
    dpadEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      try { dpadEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const targetDir = (e.target as HTMLElement)?.closest<HTMLButtonElement>('.dpad-btn[data-dir]')?.dataset.dir as 'up' | 'down' | 'left' | 'right' | undefined;
      const set = targetDir ? new Set([targetDir]) : dirsAtPoint(e.clientX, e.clientY);
      activePointers.set(e.pointerId, set);
      syncDpad();
    });
    dpadEl.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      e.stopPropagation();
      e.preventDefault();
      activePointers.set(e.pointerId, dirsAtPoint(e.clientX, e.clientY));
      syncDpad();
    });
    dpadEl.addEventListener('pointerup', releaseDpad);
    dpadEl.addEventListener('pointercancel', releaseDpad);
    dpadEl.addEventListener('lostpointercapture', releaseDpad);
    // Keep button focus/click silent
    dpadButtons.forEach((b) => b.addEventListener('click', (e) => e.preventDefault()));

    // Virtual Joystick with smooth analog vector
    let joyPid: number | null = null;
    const updateJoy = (clientX: number, clientY: number) => {
      const rect = joyEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.min(rect.width, rect.height) * 0.36;
      const mapped = toGameDelta(clientX - cx, clientY - cy);
      let dx = mapped.dx;
      let dy = mapped.dy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.handlers.onMobileJoystick(dx / maxR, -dy / maxR);
    };
    const endJoy = (e?: PointerEvent) => {
      if (e && joyPid !== null && e.pointerId !== joyPid) return;
      joyPid = null;
      joyKnob.style.transform = 'translate(0px, 0px)';
      this.handlers.onMobileJoystick(0, 0);
    };
    joyEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      joyPid = e.pointerId;
      try { joyEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      updateJoy(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointermove', (e) => {
      if (joyPid !== e.pointerId) return;
      e.stopPropagation();
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);
    joyEl.addEventListener('lostpointercapture', endJoy);

    // Hold helper for Helicopter altitude & Alt-Fire / Rockets
    const bindHold = (id: string, cb: (down: boolean) => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      let pid: number | null = null;
      const off = (e?: PointerEvent) => {
        if (e && pid !== null && e.pointerId !== pid) return;
        pid = null;
        el.classList.remove('active');
        cb(false);
      };
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        pid = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        el.classList.add('active');
        cb(true);
      });
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('lostpointercapture', off);
    };
    bindHold('btn-mob-alt-up', (d) => this.handlers.onMobileAlt('up', d));
    bindHold('btn-mob-alt-down', (d) => this.handlers.onMobileAlt('down', d));
    bindHold('btn-mob-altfire', (d) => this.handlers.onMobileAltFire(d));

    // Utility action tap buttons
    document.getElementById('btn-mob-vehicle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onToggleVehicle();
    });
    document.getElementById('btn-mob-medkit')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onMedkit();
    });
    document.getElementById('btn-mob-strike')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onStrikeOrZip();
    });
    document.getElementById('btn-mob-drone')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.onToggleDrone();
    });
    document.getElementById('btn-mob-map')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleFullMap();
    });

    this.initLandscapeControls();
  }

  private initLandscapeControls() {
    const syncFullscreenUi = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const isFs = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
      const isForced = document.body.classList.contains('force-landscape') && window.innerHeight > window.innerWidth;
      const active = isFs || isForced;
      document.body.classList.toggle('is-fullscreen', isFs);
      const hudBtn = document.getElementById('btn-hud-landscape');
      hudBtn?.classList.toggle('active', active);
      const hudLbl = document.getElementById('landscape-label');
      if (hudLbl) hudLbl.textContent = active ? 'EXIT' : 'HORIZ';
      const menuBtn = document.getElementById('btn-menu-landscape');
      menuBtn?.classList.toggle('active', active);
      const menuLbl = document.getElementById('menu-landscape-label');
      if (menuLbl) menuLbl.textContent = active ? '⛶ EXIT HORIZ' : '↻ HORIZONTAL';
    };

    const setForceLandscape = (on: boolean) => {
      if (document.body.classList.contains('force-landscape') === on) return;
      document.body.classList.toggle('force-landscape', on);
      syncFullscreenUi();
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
    };

    const requestLandscapeFullscreen = async (enableCssFallback = true, showHint = false) => {
      const statusEl = document.getElementById('rotate-status');
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      let enteredFs = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
      try {
        if (!enteredFs) {
          if (el.requestFullscreen) {
            await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
            enteredFs = true;
          } else if (el.webkitRequestFullscreen) {
            await el.webkitRequestFullscreen();
            enteredFs = true;
          }
        }
      } catch {
        // iOS Safari or blocked fullscreen gesture
      }
      let locked = false;
      try {
        const ori = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
        if (ori?.lock) {
          await ori.lock('landscape');
          locked = true;
        }
      } catch {
        // Browser does not allow orientation lock (e.g., iOS Safari or desktop)
      }
      // If still physically portrait after trying fullscreen+lock, rotate the whole game horizontally via CSS
      if (enableCssFallback) {
        setTimeout(() => {
          if (window.innerHeight > window.innerWidth) {
            setForceLandscape(true);
            if (showHint && statusEl) statusEl.textContent = '';
          } else {
            setForceLandscape(false);
          }
        }, locked ? 260 : 80);
      } else if (showHint && statusEl && !locked) {
        statusEl.textContent = enteredFs
          ? 'Fullscreen active — turn your phone sideways for horizontal view.'
          : 'Rotate your phone sideways to play horizontally.';
      }
      syncFullscreenUi();
    };
    this.requestLandscapeFn = requestLandscapeFullscreen;

    const toggleLandscapeFullscreen = async () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      const isFs = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
      const isForced = document.body.classList.contains('force-landscape');
      if (isFs || isForced) {
        setForceLandscape(false);
        try {
          const ori = screen.orientation as ScreenOrientation & { unlock?: () => void };
          ori?.unlock?.();
        } catch { /* ignore */ }
        if (isFs) {
          try {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
          } catch { /* ignore */ }
        }
        syncFullscreenUi();
      } else {
        await requestLandscapeFullscreen(true, false);
      }
    };

    document.getElementById('btn-hud-landscape')?.addEventListener('click', (e) => {
      e.stopPropagation();
      void toggleLandscapeFullscreen();
    });
    document.getElementById('btn-menu-landscape')?.addEventListener('click', (e) => {
      e.stopPropagation();
      void toggleLandscapeFullscreen();
    });
    document.getElementById('btn-rotate-lock')?.addEventListener('click', (e) => {
      e.stopPropagation();
      void requestLandscapeFullscreen(true, true);
    });
    document.getElementById('btn-rotate-dismiss')?.addEventListener('click', (e) => {
      e.stopPropagation();
      setForceLandscape(false);
      document.body.classList.add('portrait-dismissed');
    });

    document.addEventListener('fullscreenchange', syncFullscreenUi);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUi);

    const onOrientationChange = () => {
      // Automatically drop CSS rotation if the user physically turns the phone sideways
      setTimeout(() => {
        if (window.innerWidth >= window.innerHeight && document.body.classList.contains('force-landscape')) {
          document.body.classList.remove('force-landscape');
        }
        syncFullscreenUi();
        window.dispatchEvent(new Event('resize'));
      }, 120);
      setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
    };
    window.addEventListener('orientationchange', onOrientationChange);
    window.addEventListener('resize', () => {
      if (window.innerWidth >= window.innerHeight && document.body.classList.contains('force-landscape')) {
        document.body.classList.remove('force-landscape');
        syncFullscreenUi();
      }
    });
    screen.orientation?.addEventListener?.('change', onOrientationChange);

    syncFullscreenUi();
  }

  private setMobileUiEnabled(on: boolean, persist: boolean) {
    this.mobileUiEnabled = on;
    document.body.classList.toggle('mobile-ui', on);
    const btn = document.getElementById('btn-hud-touch');
    btn?.classList.toggle('active', on);
    const lbl = document.getElementById('touch-label');
    if (lbl) lbl.textContent = on ? 'TOUCH: ON' : 'TOUCH';
    if (!on) this.resetMobileControls();
    if (persist) {
      try { localStorage.setItem('ot_mobile_ui', on ? '1' : '0'); } catch { /* ignore */ }
    }
  }

  private resetMobileControls() {
    this.handlers.onMobileDir('up', false);
    this.handlers.onMobileDir('down', false);
    this.handlers.onMobileDir('left', false);
    this.handlers.onMobileDir('right', false);
    this.handlers.onMobileJoystick(0, 0);
    this.handlers.onMobileAlt('up', false);
    this.handlers.onMobileAlt('down', false);
    this.handlers.onMobileAltFire(false);
    this.handlers.onFireHold(false);
    document.querySelectorAll('#mobile-dpad .pressed, #btn-mob-alt-up.active, #btn-mob-alt-down.active, #btn-mob-altfire.active, #btn-fire-left.active, #btn-fire-right.active')
      .forEach((el) => el.classList.remove('pressed', 'active'));
    const knob = document.getElementById('mobile-joy-knob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  private resizeNametagCanvas() {
    const vp = getGameViewport();
    this.nametagCanvas.width = vp.w;
    this.nametagCanvas.height = vp.h;
  }

  isChatOpen(): boolean {
    return this.chatOpen;
  }

  toggleFullMap() {
    this.fullMapOpen = !this.fullMapOpen;
    document.getElementById('fullmap-overlay')!.classList.toggle('hidden', !this.fullMapOpen);
  }

  toggleGuide() {
    this.guideOpen = !this.guideOpen;
    document.getElementById('guide-overlay')!.classList.toggle('hidden', !this.guideOpen);
  }

  openChat() {
    this.chatOpen = true;
    this.chatBox.classList.remove('hidden');
    this.chatInput.value = '';
    setTimeout(() => this.chatInput.focus(), 10);
  }

  closeChat() {
    this.chatOpen = false;
    this.chatBox.classList.add('hidden');
    this.chatInput.blur();
  }

  getSelectedMode(): GameMode {
    return this.selectedMode;
  }

  getSelectedMap(): BattlefieldId {
    return this.selectedMap;
  }

  getSelectedTeam(): Faction {
    return this.selectedTeam;
  }

  setMpStatus(msg: string) {
    document.getElementById('mp-status-msg')!.textContent = msg;
  }

  updateMpRoom(code: string | null, players: MpPlayerMeta[]) {
    const setup = document.getElementById('mp-setup-view')!;
    const room = document.getElementById('mp-room-view')!;
    if (!code) {
      setup.classList.remove('hidden');
      room.classList.add('hidden');
      return;
    }
    setup.classList.add('hidden');
    room.classList.remove('hidden');
    document.getElementById('mp-active-code')!.textContent = code;
    this.setMpStatus('');

    const list = document.getElementById('mp-player-list')!;
    list.innerHTML = '';
    players.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'mp-player-row';
      const color = p.team === 'ally' ? '#38bdf8' : '#fca5a5';
      row.innerHTML = `<span style="color:${color};font-weight:700">${p.name} (${p.team === 'ally' ? 'IND' : 'OPFOR'})</span><span>${p.kills}K / ${p.deaths}D</span>`;
      list.appendChild(row);
    });
  }

  setBestScore(score: number) {
    document.getElementById('menu-best-score')!.textContent = score.toLocaleString();
  }

  setUnlockedLevel(unlocked: number) {
    this.unlockedLevel = Math.max(1, Math.min(5, unlocked));
    document.querySelectorAll<HTMLButtonElement>('.level-chip').forEach((chip) => {
      const n = Number(chip.dataset.level || '1');
      chip.classList.toggle('locked', n > this.unlockedLevel);
      chip.classList.toggle('done', n < this.unlockedLevel);
    });
  }

  setSelectedLevel(levelNum: number) {
    this.selectedLevel = levelNum;
    document.querySelectorAll<HTMLButtonElement>('.level-chip').forEach((chip) => {
      chip.classList.toggle('active', Number(chip.dataset.level) === levelNum);
    });
    const el = document.getElementById('btn-lvl-num');
    if (el) el.textContent = String(levelNum);
  }

  setEnvDisplay(env: EnvTime) {
    const isDay = env === 'day';
    document.getElementById('daynight-icon')!.textContent = isDay ? '☀' : '☾';
    document.getElementById('daynight-label')!.textContent = isDay ? 'DAY' : 'NIGHT';
    document.getElementById('menu-env-label')!.textContent = `ENVIRONMENT: ${isDay ? 'DAY' : 'NIGHT'}`;
    document.getElementById('menu-env-dot')!.className = `chip-dot ${isDay ? 'day' : 'night'}`;
  }

  setAudioDisplay(muted: boolean) {
    document.getElementById('audio-icon')!.textContent = muted ? '🔇' : '🔊';
    document.getElementById('menu-audio-label')!.textContent = `AUDIO: ${muted ? 'OFF' : 'ON'}`;
  }

  setState(state: 'menu' | 'playing' | 'paused' | 'ended') {
    this.menuOverlay.classList.toggle('hidden', state !== 'menu');
    this.hud.classList.toggle('hidden', state !== 'playing' && state !== 'paused');
    this.reticle.classList.toggle('hidden', state !== 'playing');
    this.pauseOverlay.classList.toggle('hidden', state !== 'paused');
    this.endOverlay.classList.toggle('hidden', state !== 'ended');
    if (state !== 'playing') {
      this.enterPrompt.classList.add('hidden');
      this.closeChat();
      this.resetMobileControls();
      this.nametagCtx.clearRect(0, 0, this.nametagCanvas.width, this.nametagCanvas.height);
    }
  }

  updateHud(
    snap: HudSnapshot,
    blips: MinimapBlip[],
    tags: ScreenTag[],
    playerX: number,
    playerZ: number,
    playerYaw: number
  ) {
    document.getElementById('hud-mode-badge')!.textContent =
      snap.mode === 'campaign' ? `CID LVL 0${snap.levelNumber}` : MODE_LABELS[snap.mode];
    document.getElementById('hud-map-badge')!.textContent = MAP_LABELS[snap.mapId];
    document.getElementById('hud-wave')!.textContent =
      snap.mode === 'campaign' ? `CASE 0${snap.levelNumber}` : `WAVE ${String(snap.wave).padStart(2, '0')}`;
    document.getElementById('hud-objective')!.textContent = snap.objectiveText;
    const nsEl = document.getElementById('next-step-text');
    if (nsEl) nsEl.textContent = snap.nextStepText;
    (document.getElementById('hud-objective-bar') as HTMLElement).style.width = `${Math.round(snap.objectiveProgress * 100)}%`;

    // Live CID challenge checklist
    const chkEl = document.getElementById('hud-checklist')!;
    if (snap.challenges.length > 0) {
      chkEl.innerHTML = snap.challenges
        .map(
          (c) =>
            `<div class="chk-row ${c.done ? 'done' : ''}"><span>${c.done ? '✓' : '○'} ${c.label}</span><span>${c.current}/${c.target}</span></div>`
        )
        .join('');
    } else {
      chkEl.innerHTML = '';
    }

    document.getElementById('hud-score')!.textContent = snap.score.toLocaleString();
    document.getElementById('hud-kills')!.textContent = String(snap.kills);
    const fpsEl = document.getElementById('hud-fps');
    if (fpsEl) fpsEl.textContent = String(snap.fps);
    const grenEl = document.getElementById('hud-grenades');
    if (grenEl) grenEl.textContent = String(snap.grenades);
    const medCnt = document.getElementById('mob-medkit-cnt');
    if (medCnt) medCnt.textContent = String(snap.medkits);
    document.getElementById('mob-heli-alt')?.classList.toggle('hidden', snap.unitType !== 'helicopter');
    document.getElementById('btn-mob-altfire')?.classList.toggle('hidden', snap.unitType !== 'tank' && snap.unitType !== 'helicopter');
    const mobVehBtn = document.getElementById('btn-mob-vehicle');
    const mobVehLbl = document.getElementById('mob-veh-lbl');
    if (mobVehBtn && mobVehLbl) {
      const inVeh = snap.unitType !== 'soldier';
      const hasPrompt = !!snap.enterPrompt;
      mobVehBtn.classList.toggle('highlight', hasPrompt);
      mobVehLbl.textContent = inVeh ? 'EXIT' : hasPrompt ? 'ENTER' : 'DRIVE';
    }
    const strikeBtn = document.getElementById('btn-mob-strike');
    if (strikeBtn) strikeBtn.classList.toggle('highlight', snap.unitType !== 'helicopter' && snap.secondaryValue >= 1);
    document.getElementById('btn-prone')!.classList.toggle('active', snap.prone);
    document.getElementById('zone-warning')!.classList.toggle('hidden', !snap.safeZone?.playerOutside);
    const aliveEl = document.getElementById('hud-alive');
    if (aliveEl) aliveEl.textContent = String(snap.aliveCount);
    const mins = Math.floor(snap.elapsedSec / 60);
    const secs = Math.floor(snap.elapsedSec % 60);
    document.getElementById('hud-time')!.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    // Compass heading ribbon
    const dirs: [number, string][] = [
      [0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'],
    ];
    const hdg = ((snap.compassDeg % 360) + 360) % 360;
    const labels: string[] = [];
    for (let off = -60; off <= 60; off += 15) {
      const d = (Math.round(hdg / 15) * 15 + off + 360) % 360;
      const card = dirs.find(([deg]) => deg === d);
      labels.push(card ? card[1] : String(d));
    }
    const ct = document.getElementById('compass-track');
    if (ct) ct.textContent = labels.join('  ·  ');

    // Squad panel (like ref screenshot 3)
    const sqEl = document.getElementById('squad-panel');
    if (sqEl) {
      sqEl.innerHTML = snap.squad
        .map(
          (m) =>
            `<div class="squad-row"><span class="sq-badge" style="background:${m.color}">${m.idx}</span><div class="sq-info"><span class="sq-name">${m.name}</span><div class="sq-bar"><i style="width:${Math.round(m.hpRatio * 100)}%"></i></div></div></div>`
        )
        .join('');
    }

    // Scope overlay & active button highlights
    document.getElementById('scope-overlay')!.classList.toggle('hidden', !snap.adsActive);
    document.getElementById('btn-ads')!.classList.toggle('active', snap.adsActive);
    document.getElementById('btn-crouch')!.classList.toggle('active', snap.crouching);
    const fpsBtn = document.getElementById('btn-fps-toggle')!;
    fpsBtn.textContent = snap.fpsView ? 'FPS' : 'TPP';
    fpsBtn.classList.toggle('active', snap.fpsView);
    document.getElementById('slot-btn-1')!.classList.toggle('active', snap.activeSlot === 1);
    document.getElementById('slot-btn-2')!.classList.toggle('active', snap.activeSlot === 2);
    document.querySelectorAll<HTMLButtonElement>('.wp-pill').forEach((b) => {
      const label = b.textContent?.toUpperCase() || '';
      b.classList.toggle('active', snap.unitType === 'soldier' && label.includes(snap.activeWeaponName.split(' ')[0]));
    });
    const autoBtn = document.getElementById('btn-autoshoot')!;
    autoBtn.classList.toggle('active', snap.autoShoot);
    document.getElementById('autoshoot-lbl')!.textContent = snap.autoShoot ? 'AUTO: ON' : 'AUTO: OFF';

    // Heat stars (GTA-style!)
    const heatEl = document.getElementById('hud-heat-stars')!;
    heatEl.classList.toggle('high', snap.heatStars >= 4);
    heatEl.querySelectorAll('span').forEach((st, idx) => {
      st.classList.toggle('active', idx < snap.heatStars);
    });

    // MP pill
    const mpPill = document.getElementById('hud-mp-pill')!;
    if (snap.mpConnected && snap.mpRoom) {
      mpPill.classList.remove('hidden');
      document.getElementById('hud-mp-code')!.textContent = snap.mpRoom;
      document.getElementById('hud-mp-count')!.textContent = `${snap.mpPlayerCount}P`;
      document.getElementById('hud-mp-ping')!.textContent = `${snap.mpPing}ms`;
    } else {
      mpPill.classList.add('hidden');
    }

    // GTA Enter/Exit Vehicle prompt
    if (snap.enterPrompt) {
      this.enterPrompt.innerHTML = snap.enterPrompt;
      this.enterPrompt.classList.remove('hidden');
    } else {
      this.enterPrompt.classList.add('hidden');
    }

    // Pause card sync
    document.getElementById('pause-score')!.textContent = snap.score.toLocaleString();
    document.getElementById('pause-kills')!.textContent = String(snap.kills);
    document.getElementById('pause-wave')!.textContent = String(snap.wave);

    // Combo pill
    const comboEl = document.getElementById('hud-combo')!;
    if (snap.combo >= 2) {
      comboEl.textContent = `×${snap.combo} COMBO`;
      comboEl.classList.remove('hidden');
    } else {
      comboEl.classList.add('hidden');
    }

    // Unit status & Armor/HP vitals
    document.getElementById('hud-unit-name')!.textContent = snap.unitName;
    document.getElementById('hud-unit-speed')!.textContent =
      snap.unitType === 'helicopter'
        ? `${snap.speedKmh} KM/H · ${snap.altitude}M`
        : snap.unitType === 'soldier'
          ? `${snap.speedKmh} KM/H`
          : `${snap.speedKmh} KM/H · ⛽${snap.fuel}%`;

    const armorBar = document.getElementById('hud-armor-bar');
    if (armorBar) armorBar.style.width = `${Math.max(0, Math.min(1, snap.armor / Math.max(1, snap.maxArmor))) * 100}%`;
    const armorTxt = document.getElementById('hud-armor-text');
    if (armorTxt) armorTxt.textContent = String(Math.ceil(snap.armor));

    const hpLbl = document.getElementById('hud-hp-lbl');
    if (hpLbl) hpLbl.textContent = snap.unitType === 'soldier' ? 'HEALTH' : 'HULL';
    const hpRatio = Math.max(0, Math.min(1, snap.hp / snap.maxHp));
    const hpBar = document.getElementById('hud-hp-bar')!;
    hpBar.style.width = `${hpRatio * 100}%`;
    hpBar.className = `bar-fill ${hpRatio > 0.5 ? 'fill-green' : hpRatio > 0.25 ? 'fill-amber' : 'fill-danger'}`;
    document.getElementById('hud-hp-text')!.textContent = `${snap.hp}`;

    document.getElementById('bar2-lbl')!.textContent = snap.secondaryLabel;
    const secBar = document.getElementById('hud-secondary-bar')!;
    secBar.style.width = `${snap.secondaryValue * 100}%`;
    secBar.className = `bar-fill ${snap.unitType === 'helicopter' ? 'fill-cyan' : 'fill-amber'}`;
    document.getElementById('hud-secondary-text')!.textContent = snap.secondaryText;

    // Weapons (dual slots w/ reserve)
    document.getElementById('hud-w1-name')!.textContent = snap.w1Name;
    document.getElementById('hud-w1-ammo')!.textContent = snap.reloading && snap.activeSlot === 1 ? 'RELOAD' : `${snap.ammo} / ${snap.reserveAmmo}`;
    (document.getElementById('hud-w1-reload') as HTMLElement).style.width = `${snap.reloadProgress * 100}%`;
    document.getElementById('hud-w2-name')!.textContent = snap.w2Name;
    document.getElementById('hud-w2-ammo')!.textContent =
      snap.unitType === 'soldier' ? `${snap.slot2Ammo} / ${snap.slot2Reserve}` : snap.w2Text;

    // Reticle feedback
    if (snap.hitmarkerAlpha > 0.05) {
      this.hitmarker.classList.remove('hidden');
      this.hitmarker.style.opacity = String(snap.hitmarkerAlpha);
    } else {
      this.hitmarker.classList.add('hidden');
    }
    this.reticleSub.textContent = snap.reloading
      ? `RELOADING ${Math.round(snap.reloadProgress * 100)}%`
      : snap.ammo === 0
        ? 'PRESS R'
        : snap.boosting
          ? 'BOOST ACTIVE'
          : snap.unitType === 'truck'
            ? 'RAMMING SPEED'
            : `${snap.ammo} RDS`;

    const dmgArc = document.getElementById('damage-arc');
    if (dmgArc) {
      if (snap.damageDirAngle !== null && snap.damageFlash > 0.08) {
        dmgArc.classList.remove('hidden');
        dmgArc.style.transform = `rotate(${(snap.damageDirAngle * 180) / Math.PI}deg)`;
        dmgArc.style.opacity = String(Math.min(1, snap.damageFlash * 1.4));
      } else {
        dmgArc.classList.add('hidden');
      }
    }
    const rankEl = document.getElementById('menu-rank-title');
    if (rankEl) rankEl.textContent = snap.rankTitle;
    const xpEl = document.getElementById('menu-xp-val');
    if (xpEl) xpEl.textContent = String(snap.xp);

    this.damageVig.style.opacity = String(snap.damageFlash);
    this.boostVig.style.opacity = snap.boosting ? '1' : '0';

    this.setEnvDisplay(snap.envTime);
    this.setAudioDisplay(snap.muted);

    this.survivalSwitcher.classList.toggle('hidden', snap.mode !== 'survival');
    this.controlsStrip.innerHTML =
      snap.unitType === 'soldier'
        ? `<b>1-5</b> ${snap.activeWeaponName} · <b>H</b> Medkit(${snap.medkits}) · <b>X</b> Grenade(${snap.grenades}) · <b>Shift+C</b> Slide · <b>Z</b> Prone · <b>F</b> Zip-Line`
        : CONTROLS_BY_UNIT[snap.unitType];
    if (this.lastUnitType !== snap.unitType) {
      this.lastUnitType = snap.unitType;
      document.querySelectorAll<HTMLButtonElement>('.unit-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.unit === snap.unitType);
      });
    }

    this.drawMinimap(snap.mapId, blips, playerX, playerZ, playerYaw, snap.safeZone);
    if (this.fullMapOpen) this.drawMapTo(this.fullMapCtx, this.fullMapCanvas.width, snap.mapId, blips, playerX, playerZ, playerYaw, snap.safeZone);
    this.drawNametags(tags);
  }

  private drawNametags(tags: ScreenTag[]) {
    const ctx = this.nametagCtx;
    ctx.clearRect(0, 0, this.nametagCanvas.width, this.nametagCanvas.height);
    for (const t of tags) {
      ctx.save();
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      // Shadow text
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(t.label, t.screenX + 1, t.screenY - 9);
      ctx.fillStyle = t.color;
      ctx.fillText(t.label, t.screenX, t.screenY - 10);
      // Health bar
      const bw = 44;
      const bh = 4;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(t.screenX - bw / 2, t.screenY - 6, bw, bh);
      ctx.fillStyle = t.color;
      ctx.fillRect(t.screenX - bw / 2, t.screenY - 6, bw * Math.max(0, Math.min(1, t.hpRatio)), bh);
      ctx.restore();
    }
  }

  private drawMinimap(
    mapId: BattlefieldId,
    blips: MinimapBlip[],
    px: number,
    pz: number,
    yaw: number,
    safeZone: HudSnapshot['safeZone']
  ) {
    this.drawMapTo(this.minimapCtx, this.minimapCanvas.width, mapId, blips, px, pz, yaw, safeZone);
  }

  private drawMapTo(
    ctx: CanvasRenderingContext2D,
    size: number,
    mapId: BattlefieldId,
    blips: MinimapBlip[],
    px: number,
    pz: number,
    yaw: number,
    safeZone: HudSnapshot['safeZone']
  ) {
    const half = size / 2;
    const toMap = (wx: number, wz: number): [number, number] => [
      half + (wx / WORLD_SIZE) * size,
      half + (wz / WORLD_SIZE) * size,
    ];

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = mapId === 'desert' ? '#241b12' : mapId === 'urban' ? '#15181c' : '#0e1915';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(74, 222, 128, 0.1)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 4; g++) {
      const p = (size / 4) * g;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }

    if (mapId === 'urban') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.34)';
      ctx.lineWidth = 3.5;
      [-92, 0, 92].forEach((pos) => {
        const [a, b] = toMap(pos, -165);
        const [c, d] = toMap(pos, 165);
        ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
        const [e, f] = toMap(-165, pos);
        const [g, h] = toMap(165, pos);
        ctx.beginPath(); ctx.moveTo(e, f); ctx.lineTo(g, h); ctx.stroke();
      });
    } else {
      if (mapId !== 'desert') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.44)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        for (let wx = -240; wx <= 240; wx += 20) {
          const [mx, mz] = toMap(wx, riverCenterZ(wx, mapId));
          if (wx === -240) ctx.moveTo(mx, mz);
          else ctx.lineTo(mx, mz);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.3)';
      ctx.lineWidth = 2.5;
      const [r1x, r1z] = toMap(0, 220);
      const [r2x, r2z] = toMap(0, -220);
      ctx.beginPath(); ctx.moveTo(r1x, r1z); ctx.lineTo(r2x, r2z); ctx.stroke();
      // West Village & East Bazaar dirt routes on radar
      ctx.strokeStyle = 'rgba(217, 185, 130, 0.34)';
      ctx.lineWidth = 2;
      for (const rx of [-126, 126]) {
        const [a, b] = toMap(rx, 190);
        const [c, d] = toMap(rx, -190);
        ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
      }
      // East-West Railway Line on radar
      const railZ = 36;
      const [rl1x, rl1z] = toMap(-370, railZ);
      const [rl2x, rl2z] = toMap(370, railZ);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(rl1x, rl1z); ctx.lineTo(rl2x, rl2z); ctx.stroke();
      ctx.setLineDash([]);

      // Village & Bazaar district boxes
      const [vx, vz] = toMap(-126, 72);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fillRect(vx - 7, vz - 7, 14, 14);
      const [bx, bz] = toMap(126, -64);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.fillRect(bx - 7, bz - 7, 14, 14);
    }

    // Bases
    const [ax, az] = toMap(0, 122);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ax - 9, az - 7, 18, 14);
    const [ex, ez] = toMap(0, -125);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
    ctx.strokeRect(ex - 9, ez - 7, 18, 14);

    for (const b of blips) {
      const [mx, mz] = toMap(b.x, b.z);
      if (b.kind === 'objective') {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(mx - 3, mz - 3, 6, 6);
      } else if (b.kind === 'intel') {
        ctx.fillStyle = '#fde047';
        ctx.beginPath(); ctx.arc(mx, mz, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
      } else if (b.kind === 'informant') {
        ctx.fillStyle = '#34d399';
        ctx.beginPath(); ctx.arc(mx, mz, 4.0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
      } else if (b.kind === 'civ') {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
        ctx.fillRect(mx - 1.5, mz - 1.5, 3, 3);
      } else if (b.kind === 'pickup') {
        ctx.fillStyle = '#4ade80';
        ctx.beginPath(); ctx.arc(mx, mz, 2.3, 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'parked') {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(mx - 2.4, mz - 2.4, 4.8, 4.8);
      } else if (b.kind === 'remote_ally') {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath(); ctx.arc(mx, mz, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (b.kind === 'remote_enemy') {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath(); ctx.arc(mx, mz, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (b.kind === 'ally') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(mx, mz, 2.7, 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'enemy_air') {
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mx, mz - 4); ctx.lineTo(mx + 4, mz + 3); ctx.lineTo(mx - 4, mz + 3);
        ctx.closePath(); ctx.stroke();
      } else if (b.kind === 'jet') {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath(); ctx.arc(mx, mz, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(mx, mz, 2.9, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Blue Safe Zone Ring on Radar & Fullscreen Tactical Map!
    if (safeZone) {
      const [zx, zz] = toMap(safeZone.x, safeZone.z);
      const zr = (safeZone.radius / WORLD_SIZE) * size;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(zx, zz, Math.max(4, zr), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const [plx, plz] = toMap(px, pz);
    ctx.save();
    ctx.translate(plx, plz);
    ctx.rotate(-yaw);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-14, -26); ctx.lineTo(14, -26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(4, 4); ctx.lineTo(0, 2); ctx.lineTo(-4, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  pushKillFeed(entry: KillFeedEntry) {
    const el = document.createElement('div');
    el.className = `kill-item ${entry.kind}`;
    el.textContent = entry.text;
    this.killFeedEl.prepend(el);
    while (this.killFeedEl.children.length > 6) {
      this.killFeedEl.lastChild?.remove();
    }
    setTimeout(() => el.remove(), 4800);
  }

  showRadio(msg: string) {
    const banner = document.getElementById('radio-banner')!;
    document.getElementById('radio-text')!.textContent = msg;
    banner.classList.remove('hidden');
    if (this.radioTimeout) window.clearTimeout(this.radioTimeout);
    this.radioTimeout = window.setTimeout(() => banner.classList.add('hidden'), 4800);
  }

  showBanner(title: string, sub: string) {
    const el = document.getElementById('center-banner')!;
    document.getElementById('center-banner-title')!.textContent = title;
    document.getElementById('center-banner-sub')!.textContent = sub;
    el.classList.remove('hidden');
    if (this.bannerTimeout) window.clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => el.classList.add('hidden'), 2800);
  }

  showEnd(victory: boolean, title: string, sub: string, score: number, kills: number, wave: number, best: number, hasNextLevel = false) {
    const tag = document.getElementById('end-tag')!;
    tag.textContent = victory ? 'MISSION ACCOMPLISHED' : 'UNIT DESTROYED';
    tag.className = `modal-tag ${victory ? 'victory' : 'danger'}`;
    document.getElementById('end-title')!.textContent = title;
    document.getElementById('end-sub')!.textContent = sub;
    document.getElementById('end-score')!.textContent = score.toLocaleString();
    document.getElementById('end-kills')!.textContent = String(kills);
    document.getElementById('end-wave')!.textContent = String(wave);
    document.getElementById('end-best')!.textContent = best.toLocaleString();
    document.getElementById('btn-end-next')!.classList.toggle('hidden', !hasNextLevel);
    this.setBestScore(best);
  }
}
