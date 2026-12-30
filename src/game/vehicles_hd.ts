import * as THREE from 'three';
import { CivCarKind, Faction } from '../types';
import { ModelParts } from './models';

/**
 * High-Detail Sculpted Procedural Vehicles (Civilian Sedan/Taxi/Van/Bus, Police Patrol SUV, Dirt Bike)
 * Replaces flat boxy primitives with beveled aerodynamic profiles, clearcoat PBR paint,
 * transparent reflective glass, alloy wheels, LED lighting & contact shadows.
 */

const SHARED_SHADOW_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(48, 48, 10, 48, 48, 46);
  g.addColorStop(0, 'rgba(0,0,0,0.58)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  return new THREE.CanvasTexture(c);
})();

function addContactShadow(root: THREE.Object3D, w: number, d: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: SHARED_SHADOW_TEX,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  root.add(m);
}

function makeAlloyWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rimR = radius * 0.66;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width + 0.02, 12), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, rimR * 1.65, radius * 0.14), rimMat);
    sp.rotation.x = a;
    g.add(sp);
  }
  return g;
}

const SEDAN_PAINTS = [0xd93829, 0x1d4ed8, 0xf1f5f9, 0x15803d, 0x334155, 0xea580c, 0x0284c7, 0x0f172a];

export function createRealisticCivilianCar(kind: CivCarKind, seed = 0): ModelParts {
  const root = new THREE.Group();
  const paintHex =
    kind === 'taxi' ? 0xf59e0b :
    kind === 'van' ? 0xf1f5f9 :
    kind === 'bus' ? 0x1e40af :
    SEDAN_PAINTS[seed % SEDAN_PAINTS.length];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: kind === 'bus' || kind === 'van' ? 0.35 : 0.72,
    roughness: kind === 'bus' || kind === 'van' ? 0.32 : 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1d2e,
    metalness: 0.18,
    roughness: 0.06,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.72, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.88, metalness: 0.06 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfff3c4, emissiveIntensity: 2.2, roughness: 0.12 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.8, roughness: 0.15 });

  const wheels: THREE.Object3D[] = [];

  if (kind === 'bus') {
    addContactShadow(root, 3.2, 9.6);
    const s = new THREE.Shape();
    s.moveTo(-4.4, 0.35);
    s.lineTo(4.2, 0.35);
    s.quadraticCurveTo(4.5, 0.45, 4.45, 2.75);
    s.quadraticCurveTo(4.4, 3.2, 3.9, 3.25);
    s.lineTo(-4.1, 3.25);
    s.quadraticCurveTo(-4.48, 3.2, -4.48, 2.75);
    s.closePath();
    const bGeo = new THREE.ExtrudeGeometry(s, { depth: 2.52, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 2 });
    bGeo.translate(0, 0, -1.26);
    bGeo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(bGeo, bodyMat);
    body.castShadow = true; body.receiveShadow = true;
    root.add(body);
    // Accent livery stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.34, 8.7), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }));
    stripe.position.y = 1.48; root.add(stripe);
    // Panoramic dark glass windows
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.92, 7.6), glassMat);
    win.position.set(0, 2.38, 0); root.add(win);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.15, 0.16), glassMat);
    frontWin.position.set(0, 2.3, -4.52); root.add(frontWin);
    // Roof AC pods
    for (const az of [-1.8, 1.6]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.34, 1.6), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }));
      ac.position.set(0, 3.44, az); root.add(ac);
    }
    // Headlights / Taillights / Destination board
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 0.08), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    board.position.set(0, 3.0, -4.55); root.add(board);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), headMat);
      hl.position.set(side * 0.92, 0.92, -4.55); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.1), tailMat);
      tl.position.set(side * 1.02, 1.18, 4.52); root.add(tl);
      for (const wz of [-2.75, 2.75]) {
        const wh = makeAlloyWheel(0.52, 0.36, tireMat, rimMat);
        wh.position.set(side * 1.24, 0.52, wz);
        root.add(wh); wheels.push(wh);
      }
    }
  } else if (kind === 'van') {
    addContactShadow(root, 2.55, 5.7);
    const s = new THREE.Shape();
    s.moveTo(-2.55, 0.34);
    s.lineTo(2.4, 0.34);
    s.lineTo(2.58, 0.85);
    s.lineTo(2.15, 1.48);
    s.lineTo(1.18, 2.24);
    s.lineTo(-2.38, 2.28);
    s.quadraticCurveTo(-2.62, 2.22, -2.6, 1.9);
    s.closePath();
    const vGeo = new THREE.ExtrudeGeometry(s, { depth: 1.94, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
    vGeo.translate(0, 0, -0.97);
    vGeo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(vGeo, bodyMat);
    body.castShadow = true; body.receiveShadow = true; root.add(body);
    const wind = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.78), glassMat);
    wind.position.set(0, 1.84, -1.72); wind.rotation.x = -0.68; root.add(wind);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.32, 0.12), darkMat);
    grille.position.set(0, 0.78, -2.62); root.add(grille);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), headMat);
      hl.position.set(side * 0.78, 0.9, -2.62); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.1), tailMat);
      tl.position.set(side * 0.9, 1.28, 2.64); root.add(tl);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.14), darkMat);
      mir.position.set(side * 1.14, 1.56, -1.35); root.add(mir);
      for (const wz of [-1.62, 1.62]) {
        const wh = makeAlloyWheel(0.42, 0.28, tireMat, rimMat);
        wh.position.set(side * 0.98, 0.42, wz); root.add(wh); wheels.push(wh);
      }
    }
  } else {
    // Sculpted Modern Sedan / Taxi
    addContactShadow(root, 2.35, 4.95);
    const s = new THREE.Shape();
    s.moveTo(-2.18, 0.32);
    s.lineTo(2.18, 0.32);
    s.quadraticCurveTo(2.26, 0.62, 2.02, 0.82);
    s.lineTo(1.18, 0.92);
    s.lineTo(0.42, 1.48);
    s.lineTo(-0.88, 1.48);
    s.lineTo(-1.58, 0.96);
    s.lineTo(-2.08, 0.9);
    s.closePath();
    const cGeo = new THREE.ExtrudeGeometry(s, { depth: 1.76, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3, curveSegments: 10 });
    cGeo.translate(0, 0, -0.88);
    cGeo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(cGeo, bodyMat);
    body.castShadow = true; body.receiveShadow = true; root.add(body);

    // Front & rear slanted glass + side windows
    const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.78), glassMat);
    fGlass.position.set(0, 1.24, -0.85); fGlass.rotation.x = -0.92; root.add(fGlass);
    const rGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.74), glassMat);
    rGlass.position.set(0, 1.24, 1.24); rGlass.rotation.x = -2.28; root.add(rGlass);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.24, 0.12), darkMat);
    grille.position.set(0, 0.56, -2.22); root.add(grille);

    if (kind === 'taxi') {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.22, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 2.0 })
      );
      sign.position.set(0, 1.66, 0.05); root.add(sign);
    }

    for (const side of [-1, 1]) {
      const sWin = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.38), glassMat);
      sWin.position.set(side * 0.965, 1.22, 0.18); sWin.rotation.y = side * (Math.PI / 2); root.add(sWin);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.14), bodyMat);
      mir.position.set(side * 1.04, 1.04, -0.82); root.add(mir);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.2), darkMat);
      handle.position.set(side * 0.97, 0.88, 0.15); root.add(handle);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.1), headMat);
      hl.position.set(side * 0.68, 0.72, -2.22); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.1), tailMat);
      tl.position.set(side * 0.66, 0.82, 2.2); root.add(tl);
      for (const wz of [-1.36, 1.36]) {
        const wh = makeAlloyWheel(0.36, 0.24, tireMat, rimMat);
        wh.position.set(side * 0.92, 0.36, wz); root.add(wh); wheels.push(wh);
      }
    }
  }

  return { root, wheels };
}

export function createRealisticPoliceVan(): ModelParts & { sirenRed: THREE.MeshBasicMaterial; sirenBlue: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  addContactShadow(root, 2.65, 5.6);

  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.24, clearcoat: 0.95, envMapIntensity: 1.5 });
  const navyMat = new THREE.MeshPhysicalMaterial({ color: 0x1e3a8a, metalness: 0.55, roughness: 0.26, clearcoat: 0.9 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.6, clearcoat: 1.0, envMapIntensity: 1.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.65, metalness: 0.55 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 });

  const s = new THREE.Shape();
  s.moveTo(-2.5, 0.36);
  s.lineTo(2.42, 0.36);
  s.lineTo(2.54, 0.92);
  s.lineTo(1.65, 1.15);
  s.lineTo(1.05, 2.08);
  s.lineTo(-2.3, 2.12);
  s.quadraticCurveTo(-2.55, 2.08, -2.52, 1.72);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 2.02, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
  geo.translate(0, 0, -1.01);
  geo.rotateY(Math.PI / 2);
  const body = new THREE.Mesh(geo, whiteMat);
  body.castShadow = true; body.receiveShadow = true; root.add(body);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 5.02), navyMat);
  stripe.position.set(0, 1.08, 0); root.add(stripe);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.82), glassMat);
  windshield.position.set(0, 1.66, -1.48); windshield.rotation.x = -0.68; root.add(windshield);

  // Heavy tactical steel push bumper
  const bull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.22), darkMat);
  bull.position.set(0, 0.86, -2.66); root.add(bull);

  // Emissive flashing red / blue roof lightbar
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 0.38), darkMat);
  barBase.position.set(0, 2.24, -0.3); root.add(barBase);
  const sirenRed = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  const sirenBlue = new THREE.MeshBasicMaterial({ color: 0x2288ff });
  const redL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.34), sirenRed);
  redL.position.set(-0.4, 2.38, -0.3); root.add(redL);
  const blueR = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.34), sirenBlue);
  blueR.position.set(0.4, 2.38, -0.3); root.add(blueR);

  const wheels: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.16, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xe0f2fe, emissiveIntensity: 2.8 })
    );
    hl.position.set(side * 0.78, 0.92, -2.6); root.add(hl);
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.4 })
    );
    tl.position.set(side * 0.86, 1.12, 2.58); root.add(tl);
    for (const wz of [-1.58, 1.62]) {
      const wh = makeAlloyWheel(0.44, 0.3, tireMat, rimMat);
      wh.position.set(side * 1.04, 0.44, wz); root.add(wh); wheels.push(wh);
    }
  }

  return { root, wheels, sirenRed, sirenBlue };
}

export function createRealisticDirtBike(faction: Faction, riderParts: ModelParts): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();
  addContactShadow(root, 1.45, 3.2);

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: isAlly ? 0x2f4b26 : 0x5c2c24,
    metalness: 0.65,
    roughness: 0.26,
    clearcoat: 0.92,
    envMapIntensity: 1.5,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.78, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.14, metalness: 0.95, envMapIntensity: 1.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.22, metalness: 0.88 });

  const wheels: THREE.Object3D[] = [];
  const makeSpokeWheel = (z: number) => {
    const wg = new THREE.Group();
    wg.position.set(0, 0.48, z);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 10, 22), darkMat);
    tire.rotation.y = Math.PI / 2; tire.castShadow = true; wg.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 20), chromeMat);
    rim.rotation.y = Math.PI / 2; wg.add(rim);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 14), chromeMat);
    disc.rotation.z = Math.PI / 2; disc.position.x = 0.07; wg.add(disc);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.64, 5), chromeMat);
      sp.rotation.x = (i * Math.PI) / 6; wg.add(sp);
    }
    root.add(wg);
    wheels.push(wg);
  };
  makeSpokeWheel(-1.16);
  makeSpokeWheel(1.12);

  // Sculpted chassis, fuel tank & fairing
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.82), darkMat);
  engine.position.set(0, 0.66, 0.04); engine.castShadow = true; root.add(engine);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.92), frameMat);
  tank.position.set(0, 1.18, -0.35); tank.rotation.x = -0.22; tank.castShadow = true; root.add(tank);
  const fenderF = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.72), frameMat);
  fenderF.position.set(0, 0.98, -1.16); fenderF.rotation.x = 0.22; root.add(fenderF);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.9), frameMat);
  tail.position.set(0, 1.16, 0.96); tail.rotation.x = -0.24; root.add(tail);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.86), darkMat);
  seat.position.set(0, 1.18, 0.34); root.add(seat);

  // Inverted Gold Front Forks + Handlebars + LED Lights
  for (const s of [-0.14, 0.14]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 1.12, 8), goldMat);
    fork.position.set(s, 0.98, -0.92); fork.rotation.x = 0.36; root.add(fork);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.04, 8), darkMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.48, -0.66); root.add(bar);
  const hl = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xe0f2fe, emissiveIntensity: 3.0 })
  );
  hl.position.set(0, 1.28, -0.98); root.add(hl);
  const tl = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.1, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.6 })
  );
  tl.position.set(0, 1.2, 1.38); root.add(tl);

  // Swept Chrome Exhaust Muffler
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 1.18, 10), chromeMat);
  pipe.rotation.x = Math.PI / 2 - 0.24; pipe.position.set(0.28, 0.88, 0.62); root.add(pipe);

  // Articulated Rider seated on bike
  riderParts.root.scale.setScalar(1.06);
  riderParts.root.position.set(0, 0.56, 0.28);
  if (riderParts.leftLeg) riderParts.leftLeg.rotation.x = 0.92;
  if (riderParts.rightLeg) riderParts.rightLeg.rotation.x = 0.92;
  if (riderParts.leftArm) riderParts.leftArm.rotation.x = 1.08;
  if (riderParts.rightArm) riderParts.rightArm.rotation.x = 1.08;
  root.add(riderParts.root);

  const headLight = new THREE.PointLight(0xffe9b5, 0, 24);
  headLight.position.set(0, 1.3, -2.0); root.add(headLight);

  return { root, wheels, headLight };
}
