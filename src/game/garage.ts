import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PlayerUnitType } from '../types';
import {
  ACCENT_SWATCHES,
  AddonStyle,
  ALL_CUSTOM_UNITS,
  applyBodyKitToModel,
  ArmorKitStyle,
  BodyKitConfig,
  BodyKitMap,
  DecalStyle,
  FinishType,
  getDefaultBodyKit,
  PAINT_PRESETS,
  randomBodyKit,
  RimStyle,
  UNIT_LABELS,
} from './bodykit';
import {
  createApcModel,
  createAttackHeliModel,
  createDirtBikeModel,
  createSoldierModel,
  createSpeedboatModel,
  createSportsCarModel,
  createTankModel,
  createTruckModel,
  ModelParts,
} from './models';
import { CarSkin, HeadlightStyle, TaillightStyle, TireStyle, WheelDesign } from './supercar';
import { ProceduralTextures } from './textures';

export interface GarageCallbacks {
  getTextures: () => ProceduralTextures;
  getBodyKits: () => BodyKitMap;
  onUpdateKit: (unit: PlayerUnitType, cfg: BodyKitConfig) => void;
  onApplyAll: (cfg: BodyKitConfig) => void;
  onResetAll: () => void;
  onOpenChange: (open: boolean) => void;
  getCurrentUnit: () => PlayerUnitType;
}

export class GarageUI {
  private overlay = document.getElementById('garage-overlay')!;
  private canvas = document.getElementById('garage-canvas') as HTMLCanvasElement;
  private controlsEl = document.getElementById('garage-controls')!;
  private tabsEl = document.getElementById('garage-tabs')!;
  private activeUnit: PlayerUnitType = 'tank';
  private isOpen = false;
  private rafId = 0;

  // Dedicated lightweight preview renderer (runs only when garage is open!)
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 100);
  private stage = new THREE.Group();
  private currentParts: ModelParts | null = null;
  private orbitYaw = 0.65;
  private orbitPitch = 0.34;
  private orbitDist = 11.5;
  private autoRotate = true;
  private dragPid: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;

  constructor(private cb: GarageCallbacks) {
    this.buildStage();
    this.bindUI();
    this.renderTabs();
  }

  private buildStage() {
    this.scene.background = new THREE.Color(0x0c1118);
    this.scene.fog = new THREE.Fog(0x0c1118, 18, 42);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1f2937, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4d6, 1.75);
    key.position.set(8, 14, 10);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rim.position.set(-10, 6, -8);
    this.scene.add(rim);

    const warmRim = new THREE.DirectionalLight(0xff9933, 0.75);
    warmRim.position.set(10, 4, -8);
    this.scene.add(warmRim);

    // Sleek rotating showroom turntable floor
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 7.2, 0.28, 48),
      new THREE.MeshStandardMaterial({ color: 0x161e29, roughness: 0.4, metalness: 0.55 })
    );
    disc.position.y = -0.14;
    this.scene.add(disc);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.15, 6.45, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    this.scene.add(ring);

    const grid = new THREE.GridHelper(13, 13, 0x334155, 0x1e293b);
    grid.position.y = 0.01;
    this.scene.add(grid);

    this.scene.add(this.stage);
  }

  private ensureRenderer() {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();
    this.resizeCanvas();
  }

  private resizeCanvas() {
    if (!this.renderer) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width || 480));
    const h = Math.max(180, Math.floor(rect.height || 300));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private bindUI() {
    document.getElementById('btn-garage-close')?.addEventListener('click', () => this.close());
    document.getElementById('btn-garage-save')?.addEventListener('click', () => this.close());

    document.getElementById('btn-garage-apply-all')?.addEventListener('click', () => {
      const cfg = this.cb.getBodyKits()[this.activeUnit];
      this.cb.onApplyAll({ ...cfg });
      this.rebuildPreview();
      this.renderControls();
    });

    document.getElementById('btn-garage-random')?.addEventListener('click', () => {
      const cfg = randomBodyKit();
      this.cb.onUpdateKit(this.activeUnit, cfg);
      this.rebuildPreview();
      this.renderControls();
    });

    document.getElementById('btn-garage-reset')?.addEventListener('click', () => {
      this.cb.onUpdateKit(this.activeUnit, getDefaultBodyKit());
      this.rebuildPreview();
      this.renderControls();
    });

    // Touch & mouse orbit on the 3D turntable canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragPid = e.pointerId;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.autoRotate = false;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.dragPid !== e.pointerId) return;
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.orbitYaw -= dx * 0.011;
      this.orbitPitch = Math.max(0.08, Math.min(1.05, this.orbitPitch + dy * 0.008));
    });
    const endDrag = (e: PointerEvent) => {
      if (this.dragPid !== e.pointerId) return;
      this.dragPid = null;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    window.addEventListener('resize', () => {
      if (this.isOpen) this.resizeCanvas();
    });
  }

  open(unit?: PlayerUnitType) {
    this.activeUnit = unit ?? this.cb.getCurrentUnit() ?? 'tank';
    this.isOpen = true;
    this.autoRotate = true;
    this.overlay.classList.remove('hidden');
    this.ensureRenderer();
    this.resizeCanvas();
    this.renderTabs();
    this.renderControls();
    this.rebuildPreview();
    this.cb.onOpenChange(true);
    this.startLoop();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    cancelAnimationFrame(this.rafId);
    this.overlay.classList.add('hidden');
    this.cb.onOpenChange(false);
  }

  isGarageOpen(): boolean {
    return this.isOpen;
  }

  private renderTabs() {
    this.tabsEl.innerHTML = ALL_CUSTOM_UNITS.map((u) => {
      const meta = UNIT_LABELS[u];
      const active = u === this.activeUnit ? 'active' : '';
      return `<button class="g-tab ${active}" data-unit="${u}" type="button"><span>${meta.icon}</span><small>${meta.name}</small></button>`;
    }).join('');
    this.tabsEl.querySelectorAll<HTMLButtonElement>('.g-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeUnit = (btn.dataset.unit as PlayerUnitType) || 'tank';
        this.autoRotate = true;
        this.renderTabs();
        this.renderControls();
        this.rebuildPreview();
      });
    });
  }

  private updateField<K extends keyof BodyKitConfig>(key: K, value: BodyKitConfig[K], fullRebuild = true) {
    const cur = this.cb.getBodyKits()[this.activeUnit];
    const next: BodyKitConfig = { ...cur, [key]: value };
    this.cb.onUpdateKit(this.activeUnit, next);
    this.rebuildPreview();
    if (fullRebuild) this.renderControls();
  }

  private renderControls() {
    const cfg = this.cb.getBodyKits()[this.activeUnit];
    const meta = UNIT_LABELS[this.activeUnit];

    const finishes: { id: FinishType; label: string }[] = [
      { id: 'matte', label: 'MATTE' },
      { id: 'tactical', label: 'TACTICAL' },
      { id: 'gloss', label: 'GLOSS' },
      { id: 'chrome', label: 'CHROME' },
    ];
    const kits: { id: ArmorKitStyle; label: string }[] = [
      { id: 'stock', label: 'STOCK' },
      { id: 'kit1', label: meta.kit1 },
      { id: 'kit2', label: meta.kit2 },
    ];
    const addons: { id: AddonStyle; label: string }[] = [
      { id: 'none', label: 'NONE' },
      { id: 'addon1', label: meta.addon1 },
      { id: 'addon2', label: meta.addon2 },
    ];
    const decals: { id: DecalStyle; label: string }[] = [
      { id: 'none', label: 'NONE' },
      { id: 'stripes', label: 'STRIPES' },
      { id: 'chevron', label: 'CHEVRON' },
    ];
    const rims: { id: RimStyle; label: string }[] = [
      { id: 'stock', label: 'STOCK' },
      { id: 'gold', label: 'GOLD' },
      { id: 'neon', label: 'NEON' },
      { id: 'stealth', label: 'DARK' },
    ];

    this.controlsEl.innerHTML = `
      <div class="g-section">
        <div class="g-label">PAINT COLOR</div>
        <div class="g-swatches">
          ${PAINT_PRESETS.map(
            (p) =>
              `<button class="g-swatch ${cfg.paint === p.id ? 'active' : ''}" data-paint="${p.id}" title="${p.label}" type="button" style="background:${p.color}"></button>`
          ).join('')}
          <label class="g-color-picker ${cfg.paint === 'custom' ? 'active' : ''}" title="Custom Paint Color">
            <span>+</span>
            <input id="g-custom-paint" type="color" value="${cfg.customColor}" />
          </label>
        </div>
      </div>

      <div class="g-section">
        <div class="g-label">BODY FINISH</div>
        <div class="g-pills">
          ${finishes.map((f) => `<button class="g-pill ${cfg.finish === f.id ? 'active' : ''}" data-finish="${f.id}" type="button">${f.label}</button>`).join('')}
        </div>
      </div>

      <div class="g-section">
        <div class="g-label">BODY KIT (${meta.name})</div>
        <div class="g-pills">
          ${kits.map((k) => `<button class="g-pill ${cfg.armorKit === k.id ? 'active' : ''}" data-kit="${k.id}" type="button">${k.label}</button>`).join('')}
        </div>
      </div>

      <div class="g-section">
        <div class="g-label">REAR / ROOF ADD-ON</div>
        <div class="g-pills">
          ${addons.map((a) => `<button class="g-pill ${cfg.addon === a.id ? 'active' : ''}" data-addon="${a.id}" type="button">${a.label}</button>`).join('')}
        </div>
      </div>

      <div class="g-section">
        <div class="g-label">ACCENT &amp; NEON COLOR</div>
        <div class="g-swatches">
          ${ACCENT_SWATCHES.map(
            (c) =>
              `<button class="g-swatch ${cfg.accentColor.toLowerCase() === c.toLowerCase() ? 'active' : ''}" data-accent="${c}" type="button" style="background:${c}"></button>`
          ).join('')}
          <label class="g-color-picker" title="Custom Accent Color">
            <span>+</span>
            <input id="g-custom-accent" type="color" value="${cfg.accentColor}" />
          </label>
        </div>
      </div>

      <div class="g-section g-row-split">
        <div>
          <div class="g-label">UNDERGLOW / LED</div>
          <div class="g-pills">
            <button class="g-pill ${!cfg.underglow ? 'active' : ''}" data-glow="0" type="button">OFF</button>
            <button class="g-pill ${cfg.underglow ? 'active' : ''}" data-glow="1" type="button">ON</button>
          </div>
        </div>
        <div>
          <div class="g-label">DECALS</div>
          <div class="g-pills">
            ${decals.map((d) => `<button class="g-pill ${cfg.decal === d.id ? 'active' : ''}" data-decal="${d.id}" type="button">${d.label}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="g-section">
        <div class="g-label">WHEELS / RIMS</div>
        <div class="g-pills">
          ${rims.map((r) => `<button class="g-pill ${cfg.rims === r.id ? 'active' : ''}" data-rim="${r.id}" type="button">${r.label}</button>`).join('')}
        </div>
      </div>

      ${this.activeUnit === 'sportscar' ? `
      <div class="g-section g-row-split">
        <div>
          <div class="g-label">ALLOY WHEEL DESIGN</div>
          <div class="g-pills">
            ${(['5spoke', 'mesh', 'turbine'] as WheelDesign[]).map((wd) => `<button class="g-pill ${(cfg.wheelDesign ?? '5spoke') === wd ? 'active' : ''}" data-wdesign="${wd}" type="button">${wd === '5spoke' ? '5-SPOKE' : wd.toUpperCase()}</button>`).join('')}
          </div>
        </div>
        <div>
          <div class="g-label">TIRE STYLE</div>
          <div class="g-pills">
            ${(['street', 'slick', 'offroad'] as TireStyle[]).map((ts) => `<button class="g-pill ${(cfg.tireStyle ?? 'street') === ts ? 'active' : ''}" data-tire="${ts}" type="button">${ts.toUpperCase()}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="g-section g-row-split">
        <div>
          <div class="g-label">HEADLIGHT LED</div>
          <div class="g-pills">
            ${(['ice', 'amber', 'cyan', 'matrix'] as HeadlightStyle[]).map((hl) => `<button class="g-pill ${(cfg.headlightStyle ?? 'ice') === hl ? 'active' : ''}" data-hl="${hl}" type="button">${hl === 'matrix' ? 'PURPLE' : hl.toUpperCase()}</button>`).join('')}
          </div>
        </div>
        <div>
          <div class="g-label">TAILLIGHT STYLE</div>
          <div class="g-pills">
            ${(['crimson', 'smoked', 'cyber'] as TaillightStyle[]).map((tl) => `<button class="g-pill ${(cfg.taillightStyle ?? 'crimson') === tl ? 'active' : ''}" data-tl="${tl}" type="button">${tl.toUpperCase()}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="g-section">
        <div class="g-label">CAR SKIN / LIVERY</div>
        <div class="g-pills">
          ${(['clean', 'racing', 'carbon', 'cyber_grid'] as CarSkin[]).map((sk) => `<button class="g-pill ${(cfg.carSkin ?? 'clean') === sk ? 'active' : ''}" data-skin="${sk}" type="button">${sk === 'cyber_grid' ? 'CYBER' : sk.toUpperCase()}</button>`).join('')}
        </div>
      </div>
      ` : ''}
    `;

    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('paint', b.dataset.paint as BodyKitConfig['paint']));
    });
    const customPaint = document.getElementById('g-custom-paint') as HTMLInputElement | null;
    customPaint?.addEventListener('input', () => {
      const cur = this.cb.getBodyKits()[this.activeUnit];
      this.cb.onUpdateKit(this.activeUnit, { ...cur, paint: 'custom', customColor: customPaint.value });
      this.rebuildPreview();
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-accent]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('accentColor', b.dataset.accent!));
    });
    const customAccent = document.getElementById('g-custom-accent') as HTMLInputElement | null;
    customAccent?.addEventListener('input', () => {
      const cur = this.cb.getBodyKits()[this.activeUnit];
      this.cb.onUpdateKit(this.activeUnit, { ...cur, accentColor: customAccent.value });
      this.rebuildPreview();
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-finish]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('finish', b.dataset.finish as FinishType));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-kit]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('armorKit', b.dataset.kit as ArmorKitStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-addon]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('addon', b.dataset.addon as AddonStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-glow]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('underglow', b.dataset.glow === '1'));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-decal]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('decal', b.dataset.decal as DecalStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-rim]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('rims', b.dataset.rim as RimStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-wdesign]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('wheelDesign', b.dataset.wdesign as WheelDesign));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-tire]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('tireStyle', b.dataset.tire as TireStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-hl]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('headlightStyle', b.dataset.hl as HeadlightStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-tl]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('taillightStyle', b.dataset.tl as TaillightStyle));
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((b) => {
      b.addEventListener('click', () => this.updateField('carSkin', b.dataset.skin as CarSkin));
    });
  }

  private createPreviewModel(unit: PlayerUnitType): ModelParts {
    const tex = this.cb.getTextures();
    if (unit === 'tank') return createTankModel('ally', tex);
    if (unit === 'helicopter') return createAttackHeliModel('ally', tex);
    if (unit === 'apc') return createApcModel('ally', tex);
    if (unit === 'truck') return createTruckModel('ally', tex);
    if (unit === 'bike') return createDirtBikeModel('ally');
    if (unit === 'sportscar') return createSportsCarModel('ally');
    if (unit === 'boat') return createSpeedboatModel('ally');
    return createSoldierModel('ally');
  }

  private rebuildPreview() {
    if (this.currentParts) {
      this.stage.remove(this.currentParts.root);
      this.currentParts = null;
    }
    const unit = this.activeUnit;
    const parts = this.createPreviewModel(unit);
    const cfg = this.cb.getBodyKits()[unit];
    applyBodyKitToModel(unit, parts, cfg);

    // Frame each unit nicely on the turntable
    if (unit === 'helicopter') {
      parts.root.position.set(0, 1.5, -1.2);
      this.orbitDist = 14.5;
    } else if (unit === 'soldier') {
      parts.root.position.set(0, 0, 0);
      this.orbitDist = 5.4;
    } else if (unit === 'bike') {
      parts.root.position.set(0, 0, 0);
      this.orbitDist = 6.2;
    } else if (unit === 'sportscar') {
      parts.root.position.set(0, 0, 0);
      this.orbitDist = 6.7;
    } else if (unit === 'boat') {
      parts.root.position.set(0, 0.2, 0.4);
      this.orbitDist = 11.2;
    } else {
      parts.root.position.set(0, 0, 0);
      this.orbitDist = 11.2;
    }

    this.stage.add(parts.root);
    this.currentParts = parts;
    const titleEl = document.getElementById('garage-unit-title');
    if (titleEl) titleEl.textContent = `${UNIT_LABELS[unit].icon} ${UNIT_LABELS[unit].name} CUSTOM BODY KIT`;
  }

  private startLoop() {
    cancelAnimationFrame(this.rafId);
    const tick = () => {
      if (!this.isOpen) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.autoRotate) this.orbitYaw += 0.009;
      if (this.currentParts?.mainRotor) this.currentParts.mainRotor.rotation.y += 0.08;
      if (this.currentParts?.tailRotor) this.currentParts.tailRotor.rotation.x += 0.14;
      const targetY = this.activeUnit === 'soldier' ? 1.5 : this.activeUnit === 'helicopter' ? 1.8 : 1.1;
      const r = this.orbitDist;
      this.camera.position.set(
        Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * r,
        targetY + Math.sin(this.orbitPitch) * r,
        Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * r
      );
      this.camera.lookAt(0, targetY, 0);
      this.renderer?.render(this.scene, this.camera);
    };
    tick();
  }
}
