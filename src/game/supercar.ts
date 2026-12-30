import * as THREE from 'three';
import { Faction } from '../types';
import { ModelParts } from './models';

export type WheelDesign = '5spoke' | 'mesh' | 'turbine';
export type TireStyle = 'street' | 'slick' | 'offroad';
export type HeadlightStyle = 'ice' | 'amber' | 'cyan' | 'matrix';
export type TaillightStyle = 'crimson' | 'smoked' | 'cyber';
export type CarSkin = 'clean' | 'racing' | 'carbon' | 'cyber_grid';

export interface SportsCarRig {
  chassis: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  trimMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  wheelPivots: THREE.Group[];       // front-left, front-right (steer around Y)
  wheelSpinGroups: THREE.Group[];   // FL, FR, RL, RR (spin around X)
  caliperMeshes: THREE.Mesh[];
  steeringWheel: THREE.Group;
  headlightMat: THREE.MeshStandardMaterial;
  drlMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  exhaustFlames: THREE.Mesh[];
  underglowGroup: THREE.Group;
  underglowMat: THREE.MeshStandardMaterial;
  wheelGroupContainers: THREE.Group[]; // for swapping alloy/tire designs live
  caliperMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  decalGroup: THREE.Group;
  spoilerGroup: THREE.Group;
  bodyKitGroup: THREE.Group;
}

export const WHEEL_RADIUS = 0.36;

/**
 * Creates a sculpted low-profile tire profile via LatheGeometry (axis aligned along X).
 */
function createTireGeometry(radius: number, width: number, style: TireStyle): THREE.BufferGeometry {
  const innerR = radius * 0.68;
  const hw = width * 0.5;
  const bulge = style === 'offroad' ? 0.025 : style === 'slick' ? 0.008 : 0.015;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(innerR, -hw * 0.88),
    new THREE.Vector2(innerR + 0.03, -hw),
    new THREE.Vector2(radius * 0.86, -hw - bulge),
    new THREE.Vector2(radius * 0.985, -hw * 0.82),
    new THREE.Vector2(radius, -hw * 0.45),
    new THREE.Vector2(radius, hw * 0.45),
    new THREE.Vector2(radius * 0.985, hw * 0.82),
    new THREE.Vector2(radius * 0.86, hw + bulge),
    new THREE.Vector2(innerR + 0.03, hw),
    new THREE.Vector2(innerR, hw * 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a realistic grooved tire tread texture (normal/roughness contrast).
 */
function createTireTreadTexture(style: TireStyle): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1d20';
  ctx.fillRect(0, 0, 128, 128);
  if (style === 'street') {
    ctx.strokeStyle = '#0d0e10';
    ctx.lineWidth = 4;
    for (let x = 22; x < 120; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
    }
    ctx.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(64, y + 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128, y); ctx.lineTo(64, y + 10); ctx.stroke();
    }
  } else if (style === 'offroad') {
    ctx.fillStyle = '#0a0b0c';
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(4, y + 2, 48, 8);
      ctx.fillRect(76, y + 6, 48, 8);
    }
  } else {
    // Semi-slick subtle wear marks
    ctx.fillStyle = '#141618';
    ctx.fillRect(18, 0, 4, 128);
    ctx.fillRect(106, 0, 4, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

/**
 * Generates an aerodynamic procedural side-profile body shell with wheel arches,
 * sweeping fastback roofline, low splitter nose, and sculpted rear deck.
 */
function createMainBodyShellGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Coordinates in (z, y) plane: front is negative X here -> mapped to -Z after rotateY(-Math.PI/2)
  // Actually let's draw with +x = REAR, -x = FRONT so rotateY(Math.PI/2) puts front at -Z!
  // Wait: rotating (x,y,z) by +PI/2 around Y sends (x,0,0) -> (0,0,-x). So +x becomes -Z (FRONT)!
  // Let's draw FRONT at +x, REAR at -x!
  const rear = -2.38;
  const front = 2.38;

  s.moveTo(rear + 0.14, 0.28);
  // Rear diffuser lip up to rear bumper
  s.lineTo(rear + 0.02, 0.38);
  s.quadraticCurveTo(rear - 0.04, 0.72, rear + 0.12, 0.9);
  // Rear deck edge & haunch over rear wheel
  s.lineTo(-1.82, 0.96);
  s.quadraticCurveTo(-1.35, 1.0, -0.92, 0.88);
  // Mid waist curve
  s.lineTo(0.88, 0.84);
  // Front fender rise over front wheel arch
  s.quadraticCurveTo(1.38, 0.94, 1.78, 0.78);
  // Low sloping aerodynamic hood / nose cone
  s.quadraticCurveTo(2.18, 0.64, front - 0.04, 0.44);
  // Front bumper nose down to splitter
  s.quadraticCurveTo(front + 0.06, 0.28, front - 0.08, 0.22);
  // Underbody flat floor with front arch cutout
  s.lineTo(1.88, 0.22);
  // Front wheel arch cutout (center ~ +1.42, radius 0.41)
  s.absarc(1.42, 0.36, 0.42, -0.34, Math.PI + 0.34, false);
  // Side skirt lower sill
  s.lineTo(-0.98, 0.22);
  // Rear wheel arch cutout (center ~ -1.42, radius 0.42)
  s.absarc(-1.42, 0.36, 0.43, -0.32, Math.PI + 0.32, false);
  // Underbody to rear diffuser
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.94,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.97);
  // Rotate +PI/2 around Y so +x (front) maps to -Z (vehicle forward in game engine!)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the sculpted wide rear haunch / fender flare curves.
 */
function createHaunchGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-1.95, 0.36);
  s.quadraticCurveTo(-1.42, 1.08, -0.78, 0.84);
  s.lineTo(-0.92, 0.36);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.08);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the swappable alloy wheel + brake disc + caliper assembly.
 */
export function populateWheelVisuals(
  spinGroup: THREE.Group,
  caliperGroup: THREE.Object3D,
  design: WheelDesign,
  tireStyle: TireStyle,
  rimMat: THREE.MeshStandardMaterial,
  tireMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  isRightSide: boolean,
  isRear: boolean
): THREE.Mesh {
  while (spinGroup.children.length > 0) spinGroup.remove(spinGroup.children[0]);

  const width = isRear ? 0.34 : 0.28;
  const sideSign = isRightSide ? 1 : -1;

  // Sculpted tire with tread texture
  tireMat.map = createTireTreadTexture(tireStyle);
  tireMat.roughness = tireStyle === 'slick' ? 0.62 : tireStyle === 'offroad' ? 0.94 : 0.82;
  tireMat.needsUpdate = true;

  const tire = new THREE.Mesh(createTireGeometry(WHEEL_RADIUS, width, tireStyle), tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  // Outer machined alloy barrel
  const barrelR = WHEEL_RADIUS * 0.69;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelR, barrelR, width * 0.92, 24, 1, true),
    rimMat
  );
  barrel.rotation.z = Math.PI / 2;
  spinGroup.add(barrel);

  // Outer polished lip ring
  const lip = new THREE.Mesh(new THREE.TorusGeometry(barrelR, 0.018, 8, 28), rimMat);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = sideSign * (width * 0.44);
  spinGroup.add(lip);

  // Center hub & lug nuts
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, width * 0.68, 12), rimMat);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = sideSign * (width * 0.14);
  spinGroup.add(hub);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10),
    caliperMat
  );
  cap.rotation.z = Math.PI / 2;
  cap.position.x = sideSign * (width * 0.49);
  spinGroup.add(cap);

  // Alloy Spoke Designs
  const spokeCount = design === '5spoke' ? 5 : design === 'mesh' ? 10 : 8;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i * Math.PI * 2) / spokeCount;
    if (design === '5spoke') {
      // Twin-split Y-spoke forged alloy!
      for (const fork of [-0.14, 0.14]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.026, barrelR * 0.88, 0.028), rimMat);
        const rMid = barrelR * 0.52;
        const sa = a + fork * 0.5;
        spoke.position.set(sideSign * (width * 0.36), Math.cos(sa) * rMid, Math.sin(sa) * rMid);
        spoke.rotation.x = -(sa + fork);
        spinGroup.add(spoke);
      }
    } else if (design === 'mesh') {
      // Crossed motorsport mesh spokes
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.022, barrelR * 0.94, 0.02), rimMat);
      const rMid = barrelR * 0.5;
      spoke.position.set(sideSign * (width * 0.34), Math.cos(a) * rMid, Math.sin(a) * rMid);
      spoke.rotation.x = -(a + 0.32);
      spinGroup.add(spoke);
      const spokeB = spoke.clone();
      spokeB.rotation.x = -(a - 0.32);
      spinGroup.add(spokeB);
    } else {
      // Aero angled turbine blades
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, barrelR * 0.92, 0.068), rimMat);
      const rMid = barrelR * 0.5;
      blade.position.set(sideSign * (width * 0.37), Math.cos(a) * rMid, Math.sin(a) * rMid);
      blade.rotation.x = -(a + 0.25);
      blade.rotation.y = sideSign * 0.22;
      spinGroup.add(blade);
    }
  }

  // Drilled / Slotted Steel Brake Rotor Disc (spins with wheel!)
  const discMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.28, metalness: 0.9 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(barrelR * 0.72, barrelR * 0.72, 0.032, 20), discMat);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = sideSign * (width * 0.14);
  spinGroup.add(disc);

  // Subtle rotor drill slots ring
  const hat = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelR * 0.34, barrelR * 0.34, 0.044, 12),
    new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.48, metalness: 0.7 })
  );
  hat.rotation.z = Math.PI / 2;
  hat.position.x = sideSign * (width * 0.14);
  spinGroup.add(hat);

  // Fixed Painted Brake Caliper (mounted on steering knuckle, does NOT spin with wheel!)
  caliperGroup.children.filter((c) => c.userData?.isCaliper).forEach((c) => caliperGroup.remove(c));
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.18, 0.12), caliperMat);
  caliper.position.set(sideSign * (width * 0.18), 0.03, isRear ? 0.13 : -0.13);
  caliper.rotation.x = isRear ? -0.25 : 0.25;
  caliper.userData.isCaliper = true;
  caliperGroup.add(caliper);
  return caliper;
}

/**
 * Generates a realistic high-craft aerodynamic supercar (mid-engine V12 coupe)
 * with curved body shell, clearcoat PBR paint, detailed lights, full cabin interior,
 * steering front wheels, spinning brake rotors, fixed calipers, engine bay & ground shadow.
 */
export function createDetailedSportsCarModel(faction: Faction): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  // Dynamic chassis group bounces, pitches & rolls independently while tires stay planted on the road!
  const chassis = new THREE.Group();
  root.add(chassis);

  // --- Physically-Based Materials ---
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: isAlly ? 0x0e1522 : 0xb91c1c, // Metallic Obsidian / Racing Red
    metalness: 0.82,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x16191d,
    metalness: 0.45,
    roughness: 0.34,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.25,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    metalness: 0.65,
    roughness: 0.42,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x111a26,
    metalness: 0.15,
    roughness: 0.05,
    transparent: true,
    opacity: 0.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.0,
    side: THREE.DoubleSide,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.8,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.8,
    roughness: 0.1,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf0f9ff,
    emissiveIntensity: 3.2,
    roughness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.14,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff1111,
    emissiveIntensity: 0.35, // flares to 4.5 when braking!
    roughness: 0.14,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0.0, // flares to 3.4 when reversing!
    roughness: 0.12,
  });

  const interiorDark = new THREE.MeshStandardMaterial({ color: 0x18191d, roughness: 0.85, metalness: 0.08 });
  const seatLeather = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.72, metalness: 0.06 });
  const accentTrim = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x38bdf8 : 0xfacc15,
    emissive: isAlly ? 0x0284c7 : 0xb45309,
    emissiveIntensity: 0.8,
    roughness: 0.35,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd1d8e0,
    metalness: 0.92,
    roughness: 0.18,
    envMapIntensity: 1.6,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.84, metalness: 0.06 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.45 });

  // --- Soft Ground Contact Shadow Plane (grounds tires seamlessly!) ---
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  sg.addColorStop(0, 'rgba(0,0,0,0.68)');
  sg.addColorStop(0.68, 'rgba(0,0,0,0.34)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.65, 5.45),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.028;
  root.add(contactShadow);

  // --- 1. Sculpted Main Aerodynamic Body Shell ---
  const mainBody = new THREE.Mesh(createMainBodyShellGeometry(), bodyMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  chassis.add(mainBody);

  // Sculpted wide rear haunches (aggressive supercar hip flare!)
  const haunchGeo = createHaunchGeometry();
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(haunchGeo, bodyMat);
    h.position.set(side * 0.99, 0.01, 0);
    h.castShadow = true;
    chassis.add(h);
  }

  // Bonnet / Hood recessed cooling vent & sculpted power dome
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.44), carbonMat);
  hoodVent.position.set(0, 0.72, -1.68);
  hoodVent.rotation.x = 0.24;
  chassis.add(hoodVent);
  for (const sx of [-0.36, 0.36]) {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 1.05), bodyMat);
    crease.position.set(sx, 0.78, -1.48);
    crease.rotation.x = 0.16;
    chassis.add(crease);
  }

  // --- 2. Aggressive Front Bumper, Splitter, Grilles & Air Intakes ---
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.06, 0.68), carbonMat);
  frontSplitter.position.set(0, 0.22, -2.26);
  frontSplitter.castShadow = true;
  chassis.add(frontSplitter);

  // Front center honeycomb grille + twin side cooling ducts
  const centerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.14), trimMat);
  centerGrille.position.set(0, 0.35, -2.4);
  chassis.add(centerGrille);
  for (let gx = -0.44; gx <= 0.44; gx += 0.22) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.16), carbonMat);
    slat.position.set(gx, 0.35, -2.4);
    chassis.add(slat);
  }
  for (const side of [-1, 1]) {
    const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.16), trimMat);
    sideIntake.position.set(side * 0.76, 0.36, -2.36);
    sideIntake.rotation.y = side * -0.18;
    chassis.add(sideIntake);
    // Splitter endplate winglet
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.34), carbonMat);
    endplate.position.set(side * 1.08, 0.29, -2.32);
    chassis.add(endplate);
    // Lower LED Fog Light
    const fog = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), drlMat);
    fog.position.set(side * 0.74, 0.34, -2.44);
    chassis.add(fog);
  }

  // --- 3. Detailed LED Headlights & Razor DRL Blades ---
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.38), trimMat);
    housing.position.set(side * 0.73, 0.62, -2.14);
    housing.rotation.set(0.28, side * -0.22, side * 0.08);
    chassis.add(housing);

    // Dual Projector LEDs
    for (const px of [-0.1, 0.1]) {
      const proj = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), headlightMat);
      proj.position.set(side * 0.73 + px, 0.64, -2.26);
      chassis.add(proj);
    }

    // Razor DRL Signature Blade
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.028, 0.06), drlMat);
    drl.position.set(side * 0.73, 0.6, -2.32);
    drl.rotation.set(0.18, side * -0.24, side * 0.12);
    chassis.add(drl);
    const drlTick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.06), drlMat);
    drlTick.position.set(side * 0.52, 0.61, -2.33);
    drlTick.rotation.z = side * 0.38;
    chassis.add(drlTick);
  }

  // --- 4. Side Skirts, Door Seams, Flush Door Handles, Air Blades & Mirrors ---
  for (const side of [-1, 1]) {
    // Carbon lower side skirt aero blade
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 1.98), carbonMat);
    skirt.position.set(side * 1.01, 0.23, 0);
    chassis.add(skirt);
    // Vertical aero fin at rear of skirt
    const sFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.28), carbonMat);
    sFin.position.set(side * 1.07, 0.34, 0.86);
    chassis.add(sFin);
    // Sculpted side engine air intake pocket behind door
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.62), trimMat);
    scoop.position.set(side * 1.0, 0.68, 0.62);
    scoop.rotation.y = side * 0.14;
    chassis.add(scoop);
    // Flush aerodynamic door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.22), trimMat);
    handle.position.set(side * 1.03, 0.78, 0.18);
    chassis.add(handle);
    // Aerodynamic side mirror on sculpted stalk
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), carbonMat);
    stalk.position.set(side * 1.02, 0.9, -0.58);
    stalk.rotation.z = side * 0.22;
    chassis.add(stalk);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.095, 0.14), bodyMat);
    mirrorCap.position.set(side * 1.13, 0.94, -0.55);
    mirrorCap.rotation.y = side * -0.18;
    chassis.add(mirrorCap);
    const turnSig = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.02), drlMat);
    turnSig.position.set(side * 1.14, 0.94, -0.625);
    chassis.add(turnSig);
  }

  // --- 5. Sweeping Cabin Greenhouse, Roof, Pillars & Engine Bay ---
  // Interior dark tub floor & bulkhead
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 1.55), interiorDark);
  tub.position.set(0, 0.44, -0.05);
  chassis.add(tub);

  // Dashboard & glowing digital cockpit screen
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.28, 0.46), interiorDark);
  dash.position.set(0, 0.78, -0.68);
  chassis.add(dash);
  const gaugeScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.12, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  gaugeScreen.position.set(-0.34, 0.84, -0.46);
  chassis.add(gaugeScreen);
  const infoScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.14, 0.04),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  infoScreen.position.set(0.02, 0.82, -0.46);
  chassis.add(infoScreen);

  // Center console
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 1.15), interiorDark);
  consoleBox.position.set(0, 0.56, -0.05);
  chassis.add(consoleBox);

  // Sport Steering Wheel (rotates smoothly during turns!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.36, 0.82, -0.34);
  steeringWheel.rotation.x = 0.26;
  const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 8, 20), interiorDark);
  steeringWheel.add(swRim);
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10), trimMat);
  swHub.rotation.x = Math.PI / 2;
  steeringWheel.add(swHub);
  const swMarker = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.038, 0.046), accentTrim);
  swMarker.position.y = 0.145;
  steeringWheel.add(swMarker);
  chassis.add(steeringWheel);

  // Twin Racing Bucket Seats + Bolsters + Headrests + Harness Accent
  for (const sx of [-0.38, 0.38]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.48), seatLeather);
    cushion.position.set(sx, 0.54, 0.16);
    chassis.add(cushion);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.12), seatLeather);
    backrest.position.set(sx, 0.78, 0.38);
    backrest.rotation.x = -0.26;
    chassis.add(backrest);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), seatLeather);
    headrest.position.set(sx, 1.06, 0.45);
    chassis.add(headrest);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.14), accentTrim);
    stripe.position.set(sx, 0.8, 0.37);
    stripe.rotation.x = -0.26;
    chassis.add(stripe);
  }

  // Sweeping Double-Bubble Roof Panel
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.075, 1.24), bodyMat);
  roof.position.set(0, 1.21, 0.08);
  roof.castShadow = true;
  chassis.add(roof);
  const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.085, 0.52), carbonMat);
  roofScoop.position.set(0, 1.25, 0.25);
  chassis.add(roofScoop);

  // A-Pillars & B/C-Pillars framing the transparent glass greenhouse
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 1.04), trimMat);
    aPillar.position.set(side * 0.72, 1.02, -0.78);
    aPillar.rotation.set(0.44, side * -0.1, 0);
    chassis.add(aPillar);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 1.38), bodyMat);
    cPillar.position.set(side * 0.74, 1.08, 1.15);
    cPillar.rotation.set(-0.26, side * 0.12, 0);
    cPillar.castShadow = true;
    chassis.add(cPillar);

    // Side window glass
    const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.34), glassMat);
    sGlass.position.set(side * 0.76, 1.03, 0.04);
    sGlass.rotation.y = side * (Math.PI / 2);
    chassis.add(sGlass);
  }

  // Sweeping Windshield Glass
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.96), glassMat);
  windshield.position.set(0, 1.02, -0.82);
  windshield.rotation.x = -1.1;
  chassis.add(windshield);

  // Mid-Engine V12 Bay visible beneath transparent rear glass deck!
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.88), trimMat);
  engineBlock.position.set(0, 0.84, 1.24);
  chassis.add(engineBlock);
  for (const sx of [-0.26, 0.26]) {
    const valveCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.82),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.36, metalness: 0.55 })
    );
    valveCover.position.set(sx, 0.96, 1.24);
    chassis.add(valveCover);
  }
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.05), glassMat);
  rearGlass.position.set(0, 1.09, 1.18);
  rearGlass.rotation.x = -1.28;
  chassis.add(rearGlass);
  // Aero Rear Engine Louvres
  for (let lz = 0.82; lz <= 1.56; lz += 0.24) {
    const louvre = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.025, 0.08), carbonMat);
    louvre.position.set(0, 1.12 - (lz - 0.82) * 0.16, lz);
    louvre.rotation.x = 0.22;
    chassis.add(louvre);
  }

  // --- 6. Rear Bumper, Venturi Diffuser, Quad Exhausts, Taillights, Brake & Reverse Lights ---
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.24, 0.42), carbonMat);
  diffuser.position.set(0, 0.3, 2.24);
  chassis.add(diffuser);
  for (let fx = -0.82; fx <= 0.82; fx += 0.328) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.48), carbonMat);
    fin.position.set(fx, 0.28, 2.28);
    chassis.add(fin);
  }

  // Continuous Sculpted LED Taillight Bar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.065, 0.08), taillightMat);
  tailBar.position.set(0, 0.78, 2.41);
  chassis.add(tailBar);

  // Corner Brake Light Clusters (flare bright crimson when braking!)
  for (const side of [-1, 1]) {
    const brakeCluster = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.09), brakeLightMat);
    brakeCluster.position.set(side * 0.72, 0.72, 2.41);
    chassis.add(brakeCluster);
    // Crisp White Reverse Lights
    const revLight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.08), reverseLightMat);
    revLight.position.set(side * 0.68, 0.62, 2.42);
    chassis.add(revLight);
  }
  // Center third brake light bar at top of rear deck
  const centerBrake = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.036, 0.06), brakeLightMat);
  centerBrake.position.set(0, 1.19, 0.72);
  chassis.add(centerBrake);

  // Quad Titanium Exhaust Tips + Dynamic Nitro Afterburner Cones!
  const exhaustFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  for (const ex of [-0.54, -0.34, 0.34, 0.54]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.24, 14), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.44, 2.42);
    chassis.add(pipe);
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.25, 10),
      new THREE.MeshBasicMaterial({ color: 0x0b0c0e })
    );
    bore.rotation.x = Math.PI / 2;
    bore.position.set(ex, 0.44, 2.42);
    chassis.add(bore);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.78, 8), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(ex, 0.44, 2.86);
    flame.visible = false;
    chassis.add(flame);
    exhaustFlames.push(flame);
  }

  // --- 7. Dynamic Containers for Body Kits, Spoilers, Decals & Underglow ---
  const bodyKitGroup = new THREE.Group();
  bodyKitGroup.userData.isCarKit = true;
  chassis.add(bodyKitGroup);

  const spoilerGroup = new THREE.Group();
  spoilerGroup.userData.isCarKit = true;
  chassis.add(spoilerGroup);

  const decalGroup = new THREE.Group();
  decalGroup.userData.isCarKit = true;
  chassis.add(decalGroup);

  const underglowGroup = new THREE.Group();
  underglowGroup.userData.isCarKit = true;
  const underglowMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x38bdf8 : 0xfacc15,
    emissive: isAlly ? 0x38bdf8 : 0xfacc15,
    emissiveIntensity: 3.0,
    roughness: 0.15,
  });
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 3.6), underglowMat);
    strip.position.set(side * 1.04, 0.14, 0);
    underglowGroup.add(strip);
  }
  const ugF = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 0.06), underglowMat);
  ugF.position.set(0, 0.14, -2.18);
  underglowGroup.add(ugF);
  const ugR = ugF.clone();
  ugR.position.z = 2.18;
  underglowGroup.add(ugR);
  underglowGroup.visible = false;
  chassis.add(underglowGroup);

  // --- 8. 4 Independent Wheel Assemblies (Steering front pivots + Spinning rotors + Fixed calipers) ---
  const wheelPivots: THREE.Group[] = [];
  const wheelSpinGroups: THREE.Group[] = [];
  const wheelGroupContainers: THREE.Group[] = [];
  const caliperMeshes: THREE.Mesh[] = [];
  const wheels: THREE.Object3D[] = [];

  const wheelCoords: { x: number; z: number; isFront: boolean; isRight: boolean }[] = [
    { x: -1.0, z: -1.42, isFront: true, isRight: false },
    { x: 1.0, z: -1.42, isFront: true, isRight: true },
    { x: -1.02, z: 1.42, isFront: false, isRight: false },
    { x: 1.02, z: 1.42, isFront: false, isRight: true },
  ];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, WHEEL_RADIUS, wc.z);
    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);
    const cal = populateWheelVisuals(
      spinGroup,
      pivot,
      '5spoke',
      'street',
      rimMat,
      tireMat,
      caliperMat,
      wc.isRight,
      !wc.isFront
    );
    root.add(pivot);
    if (wc.isFront) wheelPivots.push(pivot);
    wheelSpinGroups.push(spinGroup);
    wheelGroupContainers.push(pivot);
    caliperMeshes.push(cal);
    wheels.push(spinGroup);
  }

  // Real front headlight beam Light (turned on cleanly at night!)
  const headLight = new THREE.PointLight(0xeef6ff, 0, 26);
  headLight.position.set(0, 0.9, -3.2);
  chassis.add(headLight);

  const rig: SportsCarRig = {
    chassis,
    bodyMat,
    trimMat,
    glassMat,
    wheelPivots,
    wheelSpinGroups,
    caliperMeshes,
    steeringWheel,
    headlightMat,
    drlMat,
    taillightMat,
    brakeLightMat,
    reverseLightMat,
    exhaustFlames,
    underglowGroup,
    underglowMat,
    wheelGroupContainers,
    caliperMat,
    rimMat,
    tireMat,
    decalGroup,
    spoilerGroup,
    bodyKitGroup,
  };
  root.userData.sportsCarRig = rig;

  return { root, wheels, headLight };
}
