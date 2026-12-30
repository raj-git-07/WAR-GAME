import './styles.css';
import { GameEngine } from './game/engine';
import { GarageUI } from './game/garage';
import { CAMPAIGN_LEVELS } from './game/levels';
import { GameUI } from './game/ui';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

// Friendly WebGL capability check so visitors on unsupported browsers see a clear message instead of a blank screen
function hasWebGL(): boolean {
  try {
    const test = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (test.getContext('webgl2') || test.getContext('webgl')));
  } catch {
    return false;
  }
}

if (!hasWebGL()) {
  document.body.innerHTML =
    '<div style="display:flex;min-height:100vh;align-items:center;justify-content:center;background:#0d1318;color:#f3f6f8;font-family:sans-serif;text-align:center;padding:24px;"><div><h1 style="color:#ff9933;margin-bottom:10px;">WebGL Not Available</h1><p style="color:#cbd5e1;max-width:420px;">Please enable hardware acceleration or open Operation Battlestorm X in a modern browser (Chrome, Edge, Firefox, or Safari).</p></div></div>';
  throw new Error('WebGL not supported');
}

let ui: GameUI;

const engine = new GameEngine(canvas, {
  onHudUpdate: (snap, blips, tags, px, pz, pyaw) => ui?.updateHud(snap, blips, tags, px, pz, pyaw),
  onKillFeed: (entry) => ui?.pushKillFeed(entry),
  onRadio: (msg) => ui?.showRadio(msg),
  onBanner: (title, sub) => ui?.showBanner(title, sub),
  onEnd: (victory, title, sub, score, kills, wave, best, hasNextLevel) => {
    ui?.showEnd(victory, title, sub, score, kills, wave, best, hasNextLevel);
    ui?.setUnlockedLevel(engine.getUnlockedLevel());
  },
  onStateChange: (st) => ui?.setState(st),
  onMpRoomUpdate: (code, players) => ui?.updateMpRoom(code, players),
  onMpStatus: (msg) => ui?.setMpStatus(msg),
  isChatOpen: () => ui?.isChatOpen() ?? false,
  onOpenChat: () => ui?.openChat(),
  onToggleMap: () => ui?.toggleFullMap(),
  onToggleGuide: () => ui?.toggleGuide(),
});

ui = new GameUI(
  {
    onSelectMap: (mapId) => {
      engine.selectMap(mapId);
      ui.setEnvDisplay(engine.getEnvTime());
    },
    onSelectLevel: (levelNum) => {
      const lvl = CAMPAIGN_LEVELS.find((l) => l.number === levelNum);
      if (lvl) {
        engine.selectMap(lvl.mapId);
        ui.setEnvDisplay(engine.getEnvTime());
      }
    },
    onDeployCampaign: (levelNum) => {
      engine.startCampaignLevel(levelNum);
    },
    onNextLevel: () => {
      const next = Math.min(CAMPAIGN_LEVELS.length, engine.getCurrentLevel() + 1);
      ui.setSelectedLevel(next);
      engine.startCampaignLevel(next);
    },
    onDeploy: (mode, mapId) => engine.startGame(mode, mapId, engine.mp.getRoomCode() ? ui.getSelectedTeam() : 'ally'),
    onResume: () => engine.resume(),
    onRestart: () => {
      if (engine.getMode() === 'campaign') engine.startCampaignLevel(engine.getCurrentLevel());
      else engine.startGame(ui.getSelectedMode(), ui.getSelectedMap(), engine.mp.getRoomCode() ? ui.getSelectedTeam() : 'ally');
    },
    onMenu: () => engine.returnToMenu(),
    onToggleEnv: () => engine.toggleEnvTime(),
    onToggleMute: () => {
      engine.audio.unlock();
      return engine.audio.toggleMute();
    },
    onPause: () => engine.pause(),
    onSwitchUnit: (unit) => engine.switchSurvivalUnit(unit),
    onMpCreate: (name, team, mode, mapId) => {
      engine.mp.createRoom(name, team, mode === 'helicopter' ? 'helicopter' : mode === 'soldier' ? 'soldier' : 'tank', mapId, engine.getEnvTime(), mode).catch((e) => {
        ui.setMpStatus(String(e?.message || 'Failed to connect'));
      });
    },
    onMpJoin: (code, name, team) => {
      engine.mp.joinRoom(code, name, team, 'tank').catch((e) => {
        ui.setMpStatus(String(e?.message || 'Failed to join'));
      });
    },
    onMpLeave: () => engine.mp.leaveRoom(),
    onChatSend: (text) => engine.mp.sendChat(text),
    onToggleAutoShoot: () => engine.toggleAutoShoot(),
    onToggleFps: () => {
      if (engine.getPlayerUnitType() === 'sportscar') {
        engine.cycleCarCamera();
        return false;
      }
      return engine.toggleFpsView();
    },
    onToggleCrouch: () => engine.toggleCrouch(),
    onToggleAds: () => engine.toggleAds(),
    onSelectWeaponSlot: (slot) => engine.selectWeaponSlot(slot),
    onTriggerJump: () => engine.triggerJump(),
    onTriggerReload: () => engine.triggerReload(),
    onFireHold: (down) => engine.setTouchFire(down),
    onDeployBR: () => engine.startBattleRoyale(),
    onDeploySpecial: (m) => engine.startSpecialMode(m),
    onCycleGraphics: () => engine.cycleGraphicsPreset(),
    onCycleWeather: () => engine.cycleWeatherMode(),
    onCycleDifficulty: () => engine.cycleDifficulty(),
    onToggleProne: () => engine.toggleProne(),
    onThrowGrenade: () => engine.throwGrenade(),
    onVolumeChange: (v) => engine.audio.setVolume(v),
    onToggleVehicle: () => engine.triggerVehicleToggle(),
    onMobileDir: (dir, down) => engine.setMobileDir(dir, down),
    onMobileJoystick: (x, y) => engine.setMobileJoystick(x, y),
    onMobileSprint: (on) => engine.setMobileSprint(on),
    onMobileAlt: (dir, down) => engine.setMobileAlt(dir, down),
    onMobileAltFire: (down) => engine.setMobileAltFire(down),
    onMobileLook: (dx, dy) => engine.addLookDelta(dx, dy),
    onMedkit: () => engine.useMedkit(),
    onStrikeOrZip: () => engine.triggerAirstrikeOrZip(),
    onToggleDrone: () => engine.toggleDrone(),
  },
  engine.getBestScore(),
  engine.getEnvTime()
);
ui.setUnlockedLevel(engine.getUnlockedLevel());

// Custom Body Kit 3D Garage (works from Main Menu, Pause Menu, AND in-game HUD!)
let wasPlayingBeforeGarage = false;
const garage = new GarageUI({
  getTextures: () => engine.getTextures(),
  getBodyKits: () => engine.getBodyKits(),
  getCurrentUnit: () => engine.getPlayerUnitType(),
  onUpdateKit: (unit, cfg) => engine.setBodyKit(unit, cfg),
  onApplyAll: (cfg) => engine.applyStyleToAllUnits(cfg),
  onResetAll: () => engine.resetBodyKits(),
  onOpenChange: (open) => {
    if (!open && wasPlayingBeforeGarage) {
      wasPlayingBeforeGarage = false;
      engine.resume();
    }
  },
});

const openGarage = (fromGameplay: boolean) => {
  if (fromGameplay) {
    wasPlayingBeforeGarage = true;
    engine.pause();
  }
  garage.open(fromGameplay ? engine.getPlayerUnitType() : ui.getSelectedMode() === 'helicopter' ? 'helicopter' : ui.getSelectedMode() === 'soldier' ? 'soldier' : 'tank');
};

document.getElementById('btn-open-garage')?.addEventListener('click', () => openGarage(false));
document.getElementById('btn-pause-garage')?.addEventListener('click', () => {
  wasPlayingBeforeGarage = false;
  garage.open(engine.getPlayerUnitType());
});
document.getElementById('btn-hud-garage')?.addEventListener('click', (e) => {
  e.stopPropagation();
  openGarage(true);
});
