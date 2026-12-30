import * as THREE from 'three';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates a tangent-space PBR Normal Map from any height/albedo canvas using a Sobel filter.
 */
function buildNormalMap(src: HTMLCanvasElement, strength = 2.2, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const size = Math.min(256, src.width);
  const tmp = document.createElement('canvas');
  tmp.width = size;
  tmp.height = size;
  const tctx = tmp.getContext('2d')!;
  tctx.drawImage(src, 0, 0, size, size);
  const data = tctx.getImageData(0, 0, size, size).data;

  const hAt = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    const i = (wy * size + wx) * 4;
    return (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
  };

  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = hAt(x - 1, y - 1), t = hAt(x, y - 1), tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y), r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1), b = hAt(x, y + 1), br = hAt(x + 1, y + 1);
      const gx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const gy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -gx * strength;
      let ny = -gy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return makeTex(out, repeatX, repeatY, false);
}

/**
 * Generates a linear PBR Roughness Map from an albedo canvas.
 */
function buildRoughnessMap(
  src: HTMLCanvasElement,
  minRough: number,
  maxRough: number,
  invert: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const size = Math.min(256, src.width);
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, 0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
    if (invert) l = 1 - l;
    const v = Math.round((minRough + l * (maxRough - minRough)) * 255);
    d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return makeTex(out, repeatX, repeatY, false);
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ProceduralTextures {
  allyCamo: THREE.CanvasTexture;
  enemyCamo: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  crosswalk: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  metalPanel: THREE.CanvasTexture;
  helipad: THREE.CanvasTexture;
  terrainNoise: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  leafCluster: THREE.CanvasTexture;
  grassBlade: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  rockTex: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  bloodPuff: THREE.CanvasTexture;
  allyInsignia: THREE.CanvasTexture;
  enemyInsignia: THREE.CanvasTexture;
  indiaFlag: THREE.CanvasTexture;
  pakistanFlag: THREE.CanvasTexture;
  dirtPath: THREE.CanvasTexture;
  villageWall: THREE.CanvasTexture;
  awningStripe: THREE.CanvasTexture;
  shopSigns: THREE.CanvasTexture[];
  // PBR Normal & Roughness maps (Sobel-generated)
  concreteNormal: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  roadNormal: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  metalNormal: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  terrainNormal: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  camoNormal: THREE.CanvasTexture;
}

export function createProceduralTextures(): ProceduralTextures {
  // 1. Allied olive-khaki digital tactical camo
  const [ac, actx] = createCanvas(256);
  const randA = mulberry32(101);
  actx.fillStyle = '#4d5c35';
  actx.fillRect(0, 0, 256, 256);
  const allyColors = ['#3b4827', '#616f43', '#7c7451', '#2e3820', '#54623a'];
  for (let i = 0; i < 180; i++) {
    actx.fillStyle = allyColors[Math.floor(randA() * allyColors.length)];
    actx.fillRect(randA() * 256 - 10, randA() * 256 - 10, 12 + randA() * 40, 8 + randA() * 26);
  }
  actx.strokeStyle = 'rgba(18,22,12,0.28)';
  actx.lineWidth = 2;
  for (let p = 0; p < 256; p += 64) {
    actx.beginPath(); actx.moveTo(p, 0); actx.lineTo(p, 256); actx.stroke();
    actx.beginPath(); actx.moveTo(0, p); actx.lineTo(256, p); actx.stroke();
  }

  // 2. OPFOR slate-desert angular camo
  const [ec, ectx] = createCanvas(256);
  const randE = mulberry32(202);
  ectx.fillStyle = '#564e47';
  ectx.fillRect(0, 0, 256, 256);
  const enemyColors = ['#383431', '#736555', '#473f37', '#8b7660', '#2b2826'];
  for (let i = 0; i < 170; i++) {
    ectx.fillStyle = enemyColors[Math.floor(randE() * enemyColors.length)];
    ectx.beginPath();
    const x = randE() * 256;
    const y = randE() * 256;
    const s = 14 + randE() * 34;
    ectx.moveTo(x, y);
    ectx.lineTo(x + s, y + randE() * 14 - 7);
    ectx.lineTo(x + s * 0.7, y + s * 0.8);
    ectx.lineTo(x - s * 0.2, y + s * 0.6);
    ectx.closePath();
    ectx.fill();
  }
  ectx.strokeStyle = 'rgba(20,18,16,0.28)';
  ectx.lineWidth = 2;
  for (let p = 0; p < 256; p += 64) {
    ectx.beginPath(); ectx.moveTo(p, 0); ectx.lineTo(p, 256); ectx.stroke();
    ectx.beginPath(); ectx.moveTo(0, p); ectx.lineTo(256, p); ectx.stroke();
  }

  // 3. Weathered concrete
  const [cc, cctx] = createCanvas(256);
  const randC = mulberry32(303);
  cctx.fillStyle = '#8b887f';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 98 + Math.floor(randC() * 68);
    cctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.28)`;
    cctx.fillRect(randC() * 256, randC() * 256, 2 + randC() * 4, 2 + randC() * 4);
  }
  cctx.strokeStyle = 'rgba(35,35,32,0.32)';
  cctx.lineWidth = 3;
  cctx.strokeRect(4, 4, 248, 120);
  cctx.strokeRect(4, 130, 248, 122);

  // 4. REALISTIC Multi-lane Asphalt Highway (tire wear tracks, aggregate, white edge stripes, double yellow center)
  const [rc, rctx] = createCanvas(512);
  const randR = mulberry32(404);
  rctx.fillStyle = '#2c2e32';
  rctx.fillRect(0, 0, 512, 512);

  // Aggregate grit
  for (let i = 0; i < 9500; i++) {
    const v = 32 + Math.floor(randR() * 46);
    rctx.fillStyle = `rgba(${v},${v},${v + 2},0.42)`;
    rctx.fillRect(randR() * 512, randR() * 512, 2 + randR() * 2, 2 + randR() * 2);
  }

  // Subtle darker tire-wear tracks in both lanes
  const drawTrack = (cx: number, w: number) => {
    const g = rctx.createLinearGradient(cx - w, 0, cx + w, 0);
    g.addColorStop(0, 'rgba(12,13,15,0)');
    g.addColorStop(0.5, 'rgba(12,13,15,0.34)');
    g.addColorStop(1, 'rgba(12,13,15,0)');
    rctx.fillStyle = g;
    rctx.fillRect(cx - w, 0, w * 2, 512);
  };
  drawTrack(118, 28);
  drawTrack(174, 28);
  drawTrack(338, 28);
  drawTrack(394, 28);

  // Gravel/concrete shoulder edge
  rctx.fillStyle = '#55524c';
  rctx.fillRect(0, 0, 26, 512);
  rctx.fillRect(486, 0, 26, 512);

  // Crisp white shoulder lines
  rctx.fillStyle = 'rgba(232, 236, 240, 0.88)';
  rctx.fillRect(34, 0, 10, 512);
  rctx.fillRect(468, 0, 10, 512);

  // Double yellow tactical highway center lines + subtle dashed lane dividers
  rctx.fillStyle = 'rgba(238, 192, 58, 0.92)';
  rctx.fillRect(243, 0, 9, 512);
  rctx.fillRect(260, 0, 9, 512);

  rctx.fillStyle = 'rgba(220, 224, 228, 0.55)';
  for (let y = 24; y < 512; y += 128) {
    rctx.fillRect(142, y, 6, 58);
    rctx.fillRect(364, y, 6, 58);
  }

  // Slight weathered cracks
  rctx.strokeStyle = 'rgba(14,15,16,0.5)';
  rctx.lineWidth = 2;
  for (let c = 0; c < 4; c++) {
    let x = 60 + randR() * 390;
    let y = randR() * 512;
    rctx.beginPath();
    rctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (randR() - 0.5) * 32;
      y += 22 + randR() * 25;
      rctx.lineTo(x, y);
    }
    rctx.stroke();
  }

  // 5. Urban Sidewalk paving tiles
  const [sw, swctx] = createCanvas(256);
  const randSW = mulberry32(606);
  swctx.fillStyle = '#9ca09e';
  swctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const v = 135 + Math.floor(randSW() * 42);
    swctx.fillStyle = `rgba(${v},${v},${v},0.3)`;
    swctx.fillRect(randSW() * 256, randSW() * 256, 2, 2);
  }
  swctx.strokeStyle = 'rgba(60,64,66,0.45)';
  swctx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    swctx.beginPath(); swctx.moveTo(g, 0); swctx.lineTo(g, 256); swctx.stroke();
    swctx.beginPath(); swctx.moveTo(0, g); swctx.lineTo(256, g); swctx.stroke();
  }

  // 6. Zebra Crosswalk
  const [cw, cwctx] = createCanvas(256);
  cwctx.fillStyle = '#2c2e32';
  cwctx.fillRect(0, 0, 256, 256);
  cwctx.fillStyle = '#e8eaec';
  for (let x = 14; x < 248; x += 38) {
    cwctx.fillRect(x, 12, 22, 232);
  }

  // 7. Urban Building Facade (multi-story concrete & reflective windows)
  const [bf, bfctx] = createCanvas(256);
  const randB = mulberry32(707);
  bfctx.fillStyle = '#75797f';
  bfctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    bfctx.fillStyle = 'rgba(30,34,40,0.22)';
    bfctx.fillRect(0, y, 256, 4);
    for (let x = 10; x < 246; x += 30) {
      const lit = randB() < 0.34;
      bfctx.fillStyle = lit ? '#ffd98e' : '#243447';
      bfctx.fillRect(x, y + 7, 20, 19);
      bfctx.fillStyle = 'rgba(255,255,255,0.12)';
      bfctx.fillRect(x + 2, y + 8, 6, 17);
    }
  }

  // 8. Military supply crate wood
  const [wc, wctx] = createCanvas(128);
  wctx.fillStyle = '#6c5a37';
  wctx.fillRect(0, 0, 128, 128);
  wctx.strokeStyle = '#3f3420';
  wctx.lineWidth = 8;
  wctx.strokeRect(4, 4, 120, 120);
  wctx.beginPath();
  wctx.moveTo(8, 8); wctx.lineTo(120, 120);
  wctx.moveTo(120, 8); wctx.lineTo(8, 120);
  wctx.stroke();
  wctx.fillStyle = '#d9b54a';
  wctx.fillRect(46, 56, 36, 16);
  wctx.fillStyle = '#2d2618';
  wctx.font = 'bold 11px sans-serif';
  wctx.textAlign = 'center';
  wctx.fillText('SUP', 64, 68);

  // 9. Corrugated metal panel
  const [mc, mctx] = createCanvas(128);
  mctx.fillStyle = '#5f6769';
  mctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 12) {
    mctx.fillStyle = 'rgba(255,255,255,0.08)';
    mctx.fillRect(x, 0, 4, 128);
    mctx.fillStyle = 'rgba(0,0,0,0.16)';
    mctx.fillRect(x + 6, 0, 4, 128);
  }

  // 10. Helipad marking
  const [hc, hctx] = createCanvas(256);
  hctx.fillStyle = '#373c3a';
  hctx.fillRect(0, 0, 256, 256);
  hctx.strokeStyle = '#e5a934';
  hctx.lineWidth = 10;
  hctx.beginPath();
  hctx.arc(128, 128, 96, 0, Math.PI * 2);
  hctx.stroke();
  hctx.fillStyle = '#e8e4d8';
  hctx.fillRect(82, 66, 20, 124);
  hctx.fillRect(154, 66, 20, 124);
  hctx.fillRect(82, 118, 92, 20);
  hctx.strokeStyle = '#d9b54a';
  hctx.lineWidth = 6;
  hctx.strokeRect(12, 12, 232, 232);

  // 11. Rich organic mottled earth/grass/pebble terrain texture (gives crisp micro-realism!)
  const [tc, tctx] = createCanvas(512);
  const randT = mulberry32(505);
  tctx.fillStyle = '#dad8ce';
  tctx.fillRect(0, 0, 512, 512);
  // Soft organic soil/foliage patches
  for (let i = 0; i < 420; i++) {
    const px = randT() * 512;
    const py = randT() * 512;
    const r = 10 + randT() * 28;
    const tone = randT() < 0.5 ? 'rgba(150,152,132,0.16)' : 'rgba(248,246,235,0.18)';
    const g = tctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(200,200,190,0)');
    tctx.fillStyle = g;
    tctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Fine grass blades & pebble speckle
  for (let i = 0; i < 12000; i++) {
    const v = 162 + Math.floor(randT() * 88);
    tctx.fillStyle = `rgba(${v},${v},${v - 4},0.48)`;
    const sz = 1 + randT() * 3.0;
    tctx.fillRect(randT() * 512, randT() * 512, sz, sz);
  }

  // 11b. Seamless shimmering water wave ripple texture
  const [wr, wrctx] = createCanvas(256);
  const randW = mulberry32(515);
  wrctx.fillStyle = '#1b5878';
  wrctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const wx = randW() * 256;
    const wy = randW() * 256;
    const len = 18 + randW() * 38;
    wrctx.strokeStyle = i % 3 === 0 ? 'rgba(215,244,255,0.38)' : 'rgba(14,52,74,0.35)';
    wrctx.lineWidth = 1.5 + randW() * 2.2;
    wrctx.beginPath();
    wrctx.moveTo(wx, wy);
    wrctx.quadraticCurveTo(wx + len * 0.5, wy - 4 + randW() * 8, wx + len, wy);
    wrctx.stroke();
  }

  // 11c. Alpha-cutout painted lush leaf cluster (Free Fire / GTA foliage cards!)
  const [lf, lfctx] = createCanvas(256);
  const randL = mulberry32(616);
  lfctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 95; i++) {
    const a = randL() * Math.PI * 2;
    const rad = Math.pow(randL(), 0.65) * 96;
    const cx = 128 + Math.cos(a) * rad;
    const cy = 128 + Math.sin(a) * rad;
    const shade = randL();
    lfctx.fillStyle = shade < 0.3 ? '#1e4a1c' : shade < 0.72 ? '#34742a' : '#6fa832';
    lfctx.save();
    lfctx.translate(cx, cy);
    lfctx.rotate(randL() * Math.PI * 2);
    lfctx.beginPath();
    lfctx.ellipse(0, 0, 14 + randL() * 14, 7 + randL() * 9, 0, 0, Math.PI * 2);
    lfctx.fill();
    lfctx.restore();
  }

  // 11d. Alpha-cutout painted wild tall grass & meadow tuft (root shadow -> sunlit golden tips!)
  const [gr, grctx] = createCanvas(256);
  const randG = mulberry32(717);
  grctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 24; i++) {
    const bx = 24 + randG() * 208;
    const h = 115 + randG() * 125;
    const lean = (randG() - 0.5) * 65;
    const grad = grctx.createLinearGradient(bx, 256, bx + lean, 256 - h);
    grad.addColorStop(0, '#2a4018');
    grad.addColorStop(0.55, randG() < 0.5 ? '#5c8c2a' : '#739c30');
    grad.addColorStop(1, '#c9c44c');
    grctx.strokeStyle = grad;
    grctx.lineWidth = 7 + randG() * 6;
    grctx.lineCap = 'round';
    grctx.beginPath();
    grctx.moveTo(bx, 256);
    grctx.quadraticCurveTo(bx + lean * 0.35, 256 - h * 0.55, bx + lean, 256 - h);
    grctx.stroke();
  }

  // 11e. Detailed furrowed tree bark texture
  const [bk, bkctx] = createCanvas(128);
  const randBk = mulberry32(818);
  bkctx.fillStyle = '#4e3924';
  bkctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 160; i++) {
    bkctx.fillStyle = randBk() < 0.5 ? 'rgba(42,28,16,0.5)' : 'rgba(110,82,52,0.35)';
    bkctx.fillRect(randBk() * 128, randBk() * 128, 3 + randBk() * 5, 16 + randBk() * 34);
  }

  // 11f. Granite & mossy natural rock texture
  const [rk, rkctx] = createCanvas(256);
  const randRk = mulberry32(919);
  rkctx.fillStyle = '#737068';
  rkctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const v = 78 + Math.floor(randRk() * 88);
    const moss = randRk() < 0.08;
    rkctx.fillStyle = moss ? 'rgba(84,110,56,0.36)' : `rgba(${v},${v - 2},${v - 6},0.42)`;
    rkctx.fillRect(randRk() * 256, randRk() * 256, 2 + randRk() * 6, 2 + randRk() * 5);
  }

  // 12. Soft radial glow sprite
  const [gc, gctx] = createCanvas(128);
  const gg = gctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gg.addColorStop(0, 'rgba(255,255,255,1)');
  gg.addColorStop(0.28, 'rgba(255,220,140,0.85)');
  gg.addColorStop(0.65, 'rgba(255,110,30,0.32)');
  gg.addColorStop(1, 'rgba(255,60,0,0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 128, 128);

  // 13. Smoke puff sprite
  const [sc, sctx] = createCanvas(128);
  const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(255,255,255,0.92)');
  sg.addColorStop(0.55, 'rgba(220,220,220,0.58)');
  sg.addColorStop(1, 'rgba(180,180,180,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);

  // 14. Stylized arcade blood splatter sprite
  const [bl, blctx] = createCanvas(128);
  const randBl = mulberry32(808);
  blctx.clearRect(0, 0, 128, 128);
  const bg = blctx.createRadialGradient(64, 64, 4, 64, 64, 40);
  bg.addColorStop(0, 'rgba(185, 16, 16, 0.96)');
  bg.addColorStop(0.6, 'rgba(135, 12, 12, 0.78)');
  bg.addColorStop(1, 'rgba(90, 5, 5, 0)');
  blctx.fillStyle = bg;
  blctx.beginPath();
  blctx.arc(64, 64, 40, 0, Math.PI * 2);
  blctx.fill();
  for (let i = 0; i < 16; i++) {
    const a = randBl() * Math.PI * 2;
    const d = 16 + randBl() * 42;
    const r = 3 + randBl() * 9;
    blctx.fillStyle = i % 2 === 0 ? 'rgba(160, 12, 12, 0.85)' : 'rgba(110, 8, 8, 0.75)';
    blctx.beginPath();
    blctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2);
    blctx.fill();
  }

  // 15. Fictional Allied insignia
  const [icA, ictxA] = createCanvas(128);
  ictxA.clearRect(0, 0, 128, 128);
  ictxA.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const x = 64 + Math.cos(a) * 52;
    const y = 64 + Math.sin(a) * 52;
    if (i === 0) ictxA.moveTo(x, y);
    else ictxA.lineTo(x, y);
  }
  ictxA.closePath();
  ictxA.fillStyle = '#1e2c1e';
  ictxA.fill();
  ictxA.lineWidth = 6;
  ictxA.strokeStyle = '#ff9933';
  ictxA.stroke();
  ictxA.beginPath();
  ictxA.arc(64, 64, 30, 0, Math.PI * 2);
  ictxA.fillStyle = '#f2efe9';
  ictxA.fill();
  ictxA.beginPath();
  ictxA.arc(64, 64, 16, 0, Math.PI * 2);
  ictxA.fillStyle = '#138808';
  ictxA.fill();
  ictxA.fillStyle = '#1a428a';
  ictxA.beginPath();
  ictxA.arc(64, 64, 7, 0, Math.PI * 2);
  ictxA.fill();

  // 16. Fictional OPFOR insignia
  const [icE, ictxE] = createCanvas(128);
  ictxE.clearRect(0, 0, 128, 128);
  ictxE.beginPath();
  ictxE.moveTo(64, 10);
  ictxE.lineTo(118, 64);
  ictxE.lineTo(64, 118);
  ictxE.lineTo(10, 64);
  ictxE.closePath();
  ictxE.fillStyle = '#241e1d';
  ictxE.fill();
  ictxE.lineWidth = 6;
  ictxE.strokeStyle = '#e04f3a';
  ictxE.stroke();
  ictxE.strokeStyle = '#f4b441';
  ictxE.lineWidth = 9;
  ictxE.beginPath();
  ictxE.moveTo(38, 72);
  ictxE.lineTo(64, 44);
  ictxE.lineTo(90, 72);
  ictxE.stroke();

  // 17. Indian Flag (saffron, white, green with Ashoka Chakra)
  const [indF, indCtx] = createCanvas(256);
  indCtx.fillStyle = '#FF9933';
  indCtx.fillRect(0, 0, 256, 86);
  indCtx.fillStyle = '#FFFFFF';
  indCtx.fillRect(0, 86, 256, 84);
  indCtx.fillStyle = '#138808';
  indCtx.fillRect(0, 170, 256, 86);
  // Ashoka Chakra
  indCtx.save();
  indCtx.translate(128, 128);
  indCtx.strokeStyle = '#000080';
  indCtx.lineWidth = 4.5;
  indCtx.beginPath();
  indCtx.arc(0, 0, 28, 0, Math.PI * 2);
  indCtx.stroke();
  indCtx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    indCtx.beginPath();
    indCtx.moveTo(0, 0);
    indCtx.lineTo(Math.cos(a) * 28, Math.sin(a) * 28);
    indCtx.stroke();
  }
  indCtx.fillStyle = '#000080';
  indCtx.beginPath();
  indCtx.arc(0, 0, 5, 0, Math.PI * 2);
  indCtx.fill();
  indCtx.restore();

  // 18. Pakistan Flag (white vertical band, dark green field, crescent & star)
  const [pakF, pakCtx] = createCanvas(256);
  pakCtx.fillStyle = '#FFFFFF';
  pakCtx.fillRect(0, 0, 64, 256);
  pakCtx.fillStyle = '#01411C';
  pakCtx.fillRect(64, 0, 192, 256);
  // White crescent
  pakCtx.fillStyle = '#FFFFFF';
  pakCtx.beginPath();
  pakCtx.arc(162, 128, 48, 0, Math.PI * 2);
  pakCtx.fill();
  pakCtx.fillStyle = '#01411C';
  pakCtx.beginPath();
  pakCtx.arc(176, 114, 41, 0, Math.PI * 2);
  pakCtx.fill();
  // 5-pointed star
  pakCtx.save();
  pakCtx.translate(193, 98);
  pakCtx.rotate(-0.4);
  pakCtx.fillStyle = '#FFFFFF';
  pakCtx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 18 : 7;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const sx = Math.cos(a) * r;
    const sy = Math.sin(a) * r;
    if (i === 0) pakCtx.moveTo(sx, sy);
    else pakCtx.lineTo(sx, sy);
  }
  pakCtx.closePath();
  pakCtx.fill();
  pakCtx.restore();

  // 19. Dusty village dirt path texture
  const [dp, dpctx] = createCanvas(256);
  const randDP = mulberry32(909);
  dpctx.fillStyle = '#9c8259';
  dpctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = randDP() < 0.5 ? 'rgba(110,86,52,0.34)' : 'rgba(196,172,126,0.3)';
    dpctx.fillStyle = v;
    dpctx.fillRect(randDP() * 256, randDP() * 256, 2 + randDP() * 4, 2 + randDP() * 4);
  }
  // Wheel ruts
  dpctx.fillStyle = 'rgba(84,64,38,0.28)';
  dpctx.fillRect(58, 0, 32, 256);
  dpctx.fillRect(166, 0, 32, 256);

  // 20. Subtle plaster / stucco village wall
  const [vw, vwctx] = createCanvas(256);
  const randVW = mulberry32(1010);
  vwctx.fillStyle = '#f2ede2';
  vwctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 215 + Math.floor(randVW() * 35);
    vwctx.fillStyle = `rgba(${v},${v - 5},${v - 12},0.35)`;
    vwctx.fillRect(randVW() * 256, randVW() * 256, 2 + randVW() * 4, 2 + randVW() * 3);
  }
  const baseGrad = vwctx.createLinearGradient(0, 195, 0, 256);
  baseGrad.addColorStop(0, 'rgba(92,76,56,0)');
  baseGrad.addColorStop(1, 'rgba(92,76,56,0.42)');
  vwctx.fillStyle = baseGrad;
  vwctx.fillRect(0, 195, 256, 61);

  // 21. Striped shop cloth awning
  const [aw, awctx] = createCanvas(128);
  for (let x = 0; x < 128; x += 32) {
    awctx.fillStyle = (x / 32) % 2 === 0 ? '#dc2626' : '#f8fafc';
    awctx.fillRect(x, 0, 32, 128);
  }

  // 22. Shop signboards (South-Asian bazaar style)
  const signDefs = [
    { label: 'CHAI & SNACKS', bg: '#7c2d12', fg: '#fde047', border: '#f59e0b' },
    { label: 'GENERAL STORE', bg: '#1e3a8a', fg: '#ffffff', border: '#38bdf8' },
    { label: 'PHARMACY +', bg: '#14532d', fg: '#bbf7d0', border: '#4ade80' },
    { label: 'AUTO GARAGE', bg: '#1e293b', fg: '#fb923c', border: '#f97316' },
    { label: 'FRESH BAKERY', bg: '#831843', fg: '#fef08a', border: '#fb7185' },
    { label: 'HARDWARE MART', bg: '#3f3f46', fg: '#facc15', border: '#eab308' },
  ];
  const shopSigns = signDefs.map((s) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = s.border;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = s.fg;
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.label, 128, 33);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  });

  const allyInsignia = new THREE.CanvasTexture(icA);
  allyInsignia.colorSpace = THREE.SRGBColorSpace;
  const enemyInsignia = new THREE.CanvasTexture(icE);
  enemyInsignia.colorSpace = THREE.SRGBColorSpace;
  const indiaFlag = new THREE.CanvasTexture(indF);
  indiaFlag.colorSpace = THREE.SRGBColorSpace;
  const pakistanFlag = new THREE.CanvasTexture(pakF);
  pakistanFlag.colorSpace = THREE.SRGBColorSpace;
  const softGlow = new THREE.CanvasTexture(gc);
  softGlow.colorSpace = THREE.SRGBColorSpace;
  const smokePuff = new THREE.CanvasTexture(sc);
  smokePuff.colorSpace = THREE.SRGBColorSpace;
  const bloodPuff = new THREE.CanvasTexture(bl);
  bloodPuff.colorSpace = THREE.SRGBColorSpace;

  return {
    allyCamo: makeTex(ac, 1, 1),
    enemyCamo: makeTex(ec, 1, 1),
    concrete: makeTex(cc, 2, 2),
    road: makeTex(rc, 1, 10),
    sidewalk: makeTex(sw, 2, 16),
    crosswalk: makeTex(cw, 1, 1),
    buildingFacade: makeTex(bf, 2, 2),
    crateWood: makeTex(wc, 1, 1),
    metalPanel: makeTex(mc, 2, 2),
    helipad: makeTex(hc, 1, 1),
    terrainNoise: makeTex(tc, 46, 46),
    waterRipple: makeTex(wr, 22, 5),
    leafCluster: makeTex(lf, 1, 1),
    grassBlade: makeTex(gr, 1, 1),
    bark: makeTex(bk, 1, 3),
    rockTex: makeTex(rk, 2, 2),
    softGlow,
    smokePuff,
    bloodPuff,
    allyInsignia,
    enemyInsignia,
    indiaFlag,
    pakistanFlag,
    dirtPath: makeTex(dp, 1, 12),
    villageWall: makeTex(vw, 1, 1),
    awningStripe: makeTex(aw, 2, 1),
    shopSigns,
    // Generated PBR Normal & Roughness channels
    concreteNormal: buildNormalMap(cc, 2.4, 2, 2),
    concreteRoughness: buildRoughnessMap(cc, 0.72, 0.96, true, 2, 2),
    roadNormal: buildNormalMap(rc, 2.6, 1, 10),
    roadRoughness: buildRoughnessMap(rc, 0.52, 0.92, true, 1, 10),
    metalNormal: buildNormalMap(mc, 3.2, 2, 2),
    metalRoughness: buildRoughnessMap(mc, 0.28, 0.65, true, 2, 2),
    terrainNormal: buildNormalMap(tc, 1.8, 46, 46),
    terrainRoughness: buildRoughnessMap(tc, 0.78, 0.98, true, 46, 46),
    rockNormal: buildNormalMap(rk, 3.0, 2, 2),
    waterNormal: buildNormalMap(wr, 2.0, 22, 5),
    camoNormal: buildNormalMap(ac, 1.5, 1, 1),
  };
}
