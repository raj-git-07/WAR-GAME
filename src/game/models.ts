import * as THREE from 'three';
import { CivCarKind, Faction } from '../types';
import { ProceduralTextures } from './textures';

export interface ModelParts {
  root: THREE.Group;
  turret?: THREE.Group;
  barrel?: THREE.Group;
  muzzlePoint?: THREE.Object3D;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  rotorBlur?: THREE.Mesh;
  wheels?: THREE.Object3D[];
  afterburners?: THREE.Mesh[];
  // Soldier limbs
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  torso?: THREE.Group;
  headLight?: THREE.PointLight;
  beacon?: THREE.Mesh;
}

function makeInsigniaPlate(tex: THREE.CanvasTexture, size = 1.0): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
}

// 1 & 2. Main Battle Tank (Indian-style Arjun-X & Enemy OPFOR-Iron MBT)
export function createTankModel(faction: Faction, tex: ProceduralTextures): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    map: isAlly ? tex.allyCamo : tex.enemyCamo,
    roughness: 0.68,
    metalness: 0.3,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.62, metalness: 0.62 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.92, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0xff9933 : 0xe04f3a,
    emissive: isAlly ? 0x6b3a00 : 0x5c130b,
    emissiveIntensity: 0.4,
    roughness: 0.5,
  });

  // Main hull body
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 6.2), hullMat);
  hull.position.set(0, 1.15, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Sloped front glacis plate
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.5, 1.6), hullMat);
  glacis.position.set(0, 1.28, -3.2);
  glacis.rotation.x = 0.46;
  glacis.castShadow = true;
  root.add(glacis);

  // Engine deck raised rear
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.34, 1.9), darkMetal);
  deck.position.set(0, 1.76, 1.95);
  root.add(deck);

  // Side skirts (reactive armor look)
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 6.4), hullMat);
    skirt.position.set(side * 1.98, 1.05, 0);
    skirt.castShadow = true;
    root.add(skirt);

    // Track housing
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 6.2), rubberMat);
    track.position.set(side * 1.55, 0.62, 0);
    track.castShadow = true;
    root.add(track);
  }

  // Spinning road wheels
  const wheels: THREE.Object3D[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.82, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const w = new THREE.Mesh(wheelGeo, darkMetal);
      w.position.set(side * 1.55, 0.52, i * 1.15);
      root.add(w);
      wheels.push(w);
    }
  }

  // Headlights
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.2, 0.14),
      new THREE.MeshBasicMaterial({ color: isAlly ? 0xfff3c4 : 0xffaa88 })
    );
    hl.position.set(side * 1.25, 1.45, -3.45);
    root.add(hl);
  }

  // Subtle ID stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.16, 0.6), trimMat);
  stripe.position.set(0, 1.55, -2.1);
  root.add(stripe);

  // Rotating Turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.95, -0.25);

  if (isAlly) {
    // Arjun-X style angular composite turret
    const tCore = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.95, 3.65), hullMat);
    tCore.position.y = 0.3;
    tCore.castShadow = true;
    turret.add(tCore);

    const tCheekL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 1.5), hullMat);
    tCheekL.position.set(-0.98, 0.32, -1.78);
    tCheekL.rotation.y = 0.34;
    turret.add(tCheekL);

    const tCheekR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 1.5), hullMat);
    tCheekR.position.set(0.98, 0.32, -1.78);
    tCheekR.rotation.y = -0.34;
    turret.add(tCheekR);

    // Rear bustle ammo rack
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.62, 1.35), darkMetal);
    bustle.position.set(0, 0.42, 2.05);
    turret.add(bustle);
  } else {
    // Enemy low-profile angular-rounded turret
    const tDome = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.85, 0.92, 8), hullMat);
    tDome.position.y = 0.32;
    tDome.castShadow = true;
    turret.add(tDome);

    const rearPod = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 1.2), darkMetal);
    rearPod.position.set(0, 0.38, 1.75);
    turret.add(rearPod);
  }

  // Commander cupola + hatch + radio antenna
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.28, 10), darkMetal);
  cupola.position.set(0.65, 0.88, 0.35);
  turret.add(cupola);

  const optics = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.22, 0.35),
    new THREE.MeshBasicMaterial({ color: isAlly ? 0x38bdf8 : 0xff4d3b })
  );
  optics.position.set(-0.6, 0.85, -1.15);
  turret.add(optics);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 2.4, 5), darkMetal);
  antenna.position.set(-1.1, 1.85, 1.3);
  turret.add(antenna);

  // Fictional faction insignia on both sides of turret
  const insTex = isAlly ? tex.allyInsignia : tex.enemyInsignia;
  const insL = makeInsigniaPlate(insTex, 0.88);
  insL.position.set(-1.46, 0.35, 0.2);
  insL.rotation.y = -Math.PI / 2;
  turret.add(insL);

  const insR = makeInsigniaPlate(insTex, 0.88);
  insR.position.set(1.46, 0.35, 0.2);
  insR.rotation.y = Math.PI / 2;
  turret.add(insR);

  // Recoiling Cannon Barrel
  const barrel = new THREE.Group();
  barrel.position.set(0, 0.36, -1.85);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.65), darkMetal);
  barrel.add(mantlet);

  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.19, 4.9, 10), darkMetal);
  tube.rotation.x = Math.PI / 2;
  tube.position.z = -2.55;
  tube.castShadow = true;
  barrel.add(tube);

  // Bore evacuator (fume extractor)
  const evac = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.9, 10), hullMat);
  evac.rotation.x = Math.PI / 2;
  evac.position.z = -2.2;
  barrel.add(evac);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0, -5.2);
  barrel.add(muzzlePoint);

  turret.add(barrel);
  root.add(turret);

  const headLight = new THREE.PointLight(isAlly ? 0xffe9b5 : 0xffaa88, 0, 20);
  headLight.position.set(0, 1.8, -4.6);
  root.add(headLight);

  return { root, turret, barrel, muzzlePoint, wheels, headLight };
}

// 3. Attack Helicopter ("Vajra-H" for Ally or OPFOR gunship)
export function createAttackHeliModel(faction: Faction, tex: ProceduralTextures): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: isAlly ? tex.allyCamo : tex.enemyCamo,
    roughness: 0.52,
    metalness: 0.42,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.55, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x223c4e : 0x422424,
    roughness: 0.15,
    metalness: 0.85,
  });

  // Sleek fuselage
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.6, 6.2), bodyMat);
  fuselage.position.set(0, 0.2, 0.2);
  fuselage.castShadow = true;
  root.add(fuselage);

  // Tapered nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 6), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.05, -4.0);
  nose.castShadow = true;
  root.add(nose);

  // Armored tandem cockpit canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.95, 3.1), glassMat);
  canopy.position.set(0, 1.05, -1.65);
  canopy.rotation.x = 0.2;
  root.add(canopy);

  // Engine pods
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 2.4, 8), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 1.15, 0.9, 0.55);
    root.add(pod);
  }

  // Stub wings with rocket pods & missiles
  const wings = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.28, 1.4), bodyMat);
  wings.position.set(0, 0.15, -0.4);
  wings.castShadow = true;
  root.add(wings);

  for (const side of [-1, 1]) {
    const rocketPod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.65, 8), darkMat);
    rocketPod.rotation.x = Math.PI / 2;
    rocketPod.position.set(side * 2.1, -0.22, -0.55);
    root.add(rocketPod);

    const missile = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 1.9, 6),
      new THREE.MeshStandardMaterial({ color: isAlly ? 0xff9933 : 0xe04f3a, roughness: 0.4 })
    );
    missile.rotation.x = Math.PI / 2;
    missile.position.set(side * 2.95, -0.2, -0.65);
    root.add(missile);
  }

  // Tail boom + stabilizer + vertical fin
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.85, 6.4), bodyMat);
  boom.position.set(0, 0.48, 6.1);
  boom.castShadow = true;
  root.add(boom);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 1.3), bodyMat);
  fin.position.set(0, 1.45, 9.0);
  fin.rotation.x = -0.22;
  root.add(fin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.8), bodyMat);
  hStab.position.set(0, 0.55, 8.7);
  root.add(hStab);

  // Landing skids
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.8, 6), darkMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(side * 1.15, -1.25, -0.35);
    root.add(skid);

    for (const sz of [-1.4, 0.9]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 5), darkMat);
      strut.position.set(side * 0.95, -0.82, sz);
      strut.rotation.z = side * 0.35;
      root.add(strut);
    }
  }

  // Chin autocannon + muzzle
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6), darkMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, -0.78, -3.55);
  root.add(gun);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.78, -4.6);
  root.add(muzzlePoint);

  // Main Rotor Assembly
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.85, -0.1);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 8), darkMat);
  mast.position.y = -0.35;
  mainRotor.add(mast);

  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 6.2), darkMat);
    blade.rotation.y = (i * Math.PI) / 2;
    blade.position.set(
      Math.sin((i * Math.PI) / 2) * 3.1,
      0.08,
      Math.cos((i * Math.PI) / 2) * 3.1
    );
    mainRotor.add(blade);
  }
  root.add(mainRotor);

  // Motion-blur rotor disc
  const rotorBlur = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 6.2, 24),
    new THREE.MeshBasicMaterial({
      color: 0x1a1f24,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rotorBlur.rotation.x = -Math.PI / 2;
  rotorBlur.position.set(0, 1.94, -0.1);
  root.add(rotorBlur);

  // Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.32, 1.65, 9.2);
  for (let i = 0; i < 2; i++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 0.22), darkMat);
    tb.rotation.x = (i * Math.PI) / 2;
    tailRotor.add(tb);
  }
  root.add(tailRotor);

  // Navigation strobe beacon
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 6, 6),
    new THREE.MeshBasicMaterial({ color: isAlly ? 0x38bdf8 : 0xff3b30 })
  );
  beacon.position.set(0, 2.55, 9.0);
  root.add(beacon);

  // Insignia
  const ins = makeInsigniaPlate(isAlly ? tex.allyInsignia : tex.enemyInsignia, 0.9);
  ins.position.set(-0.96, 0.25, 0.7);
  ins.rotation.y = -Math.PI / 2;
  root.add(ins);
  const insR = ins.clone();
  insR.position.x = 0.96;
  insR.rotation.y = Math.PI / 2;
  root.add(insR);

  return { root, mainRotor, tailRotor, rotorBlur, muzzlePoint, beacon };
}

// 4. Transport Helicopter (heavy utility / troop carrier)
export function createTransportHeliModel(faction: Faction, tex: ProceduralTextures): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: isAlly ? tex.allyCamo : tex.enemyCamo,
    roughness: 0.65,
    metalness: 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.65, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1f3644, roughness: 0.2, metalness: 0.8 });

  // Bulky cabin fuselage
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.35, 7.8), bodyMat);
  cabin.position.set(0, 0.4, 0.2);
  cabin.castShadow = true;
  root.add(cabin);

  // Rounded cockpit nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.75, 2.2), bodyMat);
  nose.position.set(0, 0.05, -4.3);
  nose.rotation.x = 0.16;
  root.add(nose);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.4), glassMat);
  windshield.position.set(0, 0.82, -4.2);
  windshield.rotation.x = 0.42;
  root.add(windshield);

  // Rear cargo ramp + tail boom
  const boom = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 6.2), bodyMat);
  boom.position.set(0, 1.15, 6.8);
  boom.castShadow = true;
  root.add(boom);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.7, 1.6), bodyMat);
  fin.position.set(0, 2.35, 9.7);
  fin.rotation.x = -0.2;
  root.add(fin);

  // Landing wheels
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.4, 10), darkMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(side * 1.6, -1.05, 1.2);
    root.add(w);
  }
  const frontW = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 8), darkMat);
  frontW.rotation.z = Math.PI / 2;
  frontW.position.set(0, -1.08, -3.5);
  root.add(frontW);

  // Side insignia
  const insL = makeInsigniaPlate(isAlly ? tex.allyInsignia : tex.enemyInsignia, 1.15);
  insL.position.set(-1.43, 0.5, 0.3);
  insL.rotation.y = -Math.PI / 2;
  root.add(insL);
  const insR = insL.clone();
  insR.position.x = 1.43;
  insR.rotation.y = Math.PI / 2;
  root.add(insR);

  // 5-blade heavy main rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.25, 0.2);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 7.2), darkMat);
    blade.rotation.y = a;
    blade.position.set(Math.sin(a) * 3.6, 0.05, Math.cos(a) * 3.6);
    mainRotor.add(blade);
  }
  root.add(mainRotor);

  const rotorBlur = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 7.1, 24),
    new THREE.MeshBasicMaterial({
      color: 0x1e2428,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rotorBlur.rotation.x = -Math.PI / 2;
  rotorBlur.position.set(0, 2.32, 0.2);
  root.add(rotorBlur);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.55, 2.55, 9.9);
  for (let i = 0; i < 3; i++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.25), darkMat);
    tb.rotation.x = (i * Math.PI * 2) / 3;
    tailRotor.add(tb);
  }
  root.add(tailRotor);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 6, 6),
    new THREE.MeshBasicMaterial({ color: isAlly ? 0x38bdf8 : 0xff5533 })
  );
  beacon.position.set(0, 3.75, 9.7);
  root.add(beacon);

  return { root, mainRotor, tailRotor, rotorBlur, beacon };
}

// 5. Fighter Jet (sleek twin-tail supersonic delta fighter)
export function createFighterJetModel(faction: Faction, tex: ProceduralTextures): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const jetMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x627380 : 0x524c48,
    roughness: 0.36,
    metalness: 0.62,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0xff9933 : 0xe04f3a,
    roughness: 0.4,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffc864,
    roughness: 0.12,
    metalness: 0.9,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.5, metalness: 0.7 });

  // Center fuselage
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.0, 9.6), jetMat);
  body.castShadow = true;
  root.add(body);

  // Sharp nose radome
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.88, 4.2, 8), darkMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.04, -6.8);
  root.add(nose);

  // Bubble canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8), glassMat);
  canopy.scale.set(0.82, 0.72, 2.2);
  canopy.position.set(0, 0.62, -2.5);
  root.add(canopy);

  // Swept delta wings (extruded triangle shape)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -2.6);
  wingShape.lineTo(5.8, 2.9);
  wingShape.lineTo(5.8, 3.9);
  wingShape.lineTo(0, 2.8);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.18, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, jetMat);
  rightWing.position.set(0.75, 0.05, 0.6);
  rightWing.castShadow = true;
  root.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.75;
  root.add(leftWing);

  // Canards
  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.1), accentMat);
    canard.position.set(side * 1.4, 0.06, -3.5);
    canard.rotation.y = side * -0.45;
    root.add(canard);
  }

  // Twin canted vertical stabilizers
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 2.3), jetMat);
    tail.position.set(side * 1.15, 1.15, 3.8);
    tail.rotation.z = side * -0.22;
    tail.rotation.x = -0.28;
    root.add(tail);
  }

  // Twin engine nozzles + glowing afterburners
  const afterburners: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.3, 10), darkMat);
    noz.rotation.x = Math.PI / 2;
    noz.position.set(side * 0.58, 0, 5.2);
    root.add(noz);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 4.2, 8),
      new THREE.MeshBasicMaterial({
        color: isAlly ? 0x67e8f9 : 0xffaa33,
        transparent: true,
        opacity: 0.85,
      })
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(side * 0.58, 0, 7.6);
    root.add(flame);
    afterburners.push(flame);
  }

  // Wing insignias
  const ins = makeInsigniaPlate(isAlly ? tex.allyInsignia : tex.enemyInsignia, 1.4);
  ins.rotation.x = -Math.PI / 2;
  ins.position.set(3.2, 0.14, 2.1);
  root.add(ins);
  const insL = ins.clone();
  insL.position.x = -3.2;
  root.add(insL);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.45, -7.2);
  root.add(muzzlePoint);

  return { root, afterburners, muzzlePoint };
}

// 6. Military Truck (6x6 tactical transport)
export function createTruckModel(faction: Faction, tex: ProceduralTextures): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: isAlly ? tex.allyCamo : tex.enemyCamo,
    roughness: 0.78,
    metalness: 0.18,
  });
  const canvasMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x686a4b : 0x5c5347,
    roughness: 0.96,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.86, metalness: 0.25 });

  // Chassis rails
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 7.2), darkMat);
  chassis.position.set(0, 0.95, 0);
  chassis.castShadow = true;
  root.add(chassis);

  // Armored Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.75, 2.2), bodyMat);
  cab.position.set(0, 2.0, -2.25);
  cab.castShadow = true;
  root.add(cab);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.65, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x203542, roughness: 0.2, metalness: 0.8 })
  );
  windshield.position.set(0, 2.35, -3.35);
  root.add(windshield);

  // Cargo bed + canvas tarp
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.8, 4.4), bodyMat);
  bed.position.set(0, 1.5, 1.25);
  bed.castShadow = true;
  root.add(bed);

  const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.4, 4.3), canvasMat);
  tarp.position.set(0, 2.55, 1.25);
  tarp.castShadow = true;
  root.add(tarp);

  // 6 Rotating wheels
  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.48, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const wz of [-2.2, 0.9, 2.45]) {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(side * 1.22, 0.58, wz);
      w.castShadow = true;
      root.add(w);
      wheels.push(w);
    }
  }

  // Headlights
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xfff2c2 })
    );
    hl.position.set(side * 0.88, 1.5, -3.38);
    root.add(hl);
  }

  const headLight = new THREE.PointLight(0xffe7aa, 0, 16);
  headLight.position.set(0, 1.5, -4.4);
  root.add(headLight);

  return { root, wheels, headLight };
}

// 7. Armored Personnel Carrier (8x8 APC with rotating autocannon turret)
export function createApcModel(faction: Faction, tex: ProceduralTextures): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    map: isAlly ? tex.allyCamo : tex.enemyCamo,
    roughness: 0.68,
    metalness: 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.72, metalness: 0.45 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.45, 6.2), hullMat);
  hull.position.set(0, 1.38, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Sloped bow
  const bow = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.9, 1.4), hullMat);
  bow.position.set(0, 1.22, -3.2);
  bow.rotation.x = 0.55;
  root.add(bow);

  // 8 wheels
  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.45, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const wz of [-2.2, -0.75, 0.75, 2.2]) {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(side * 1.48, 0.56, wz);
      w.castShadow = true;
      root.add(w);
      wheels.push(w);
    }
  }

  // Roof autocannon turret
  const turret = new THREE.Group();
  turret.position.set(0, 2.25, -0.4);
  const tBox = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.02, 0.68, 8), hullMat);
  tBox.position.y = 0.25;
  tBox.castShadow = true;
  turret.add(tBox);

  const barrel = new THREE.Group();
  barrel.position.set(0, 0.28, -0.82);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8), darkMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.z = -1.2;
  barrel.add(gun);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0, -2.6);
  barrel.add(muzzlePoint);
  turret.add(barrel);
  root.add(turret);

  const ins = makeInsigniaPlate(isAlly ? tex.allyInsignia : tex.enemyInsignia, 0.85);
  ins.position.set(-1.42, 1.4, 0.2);
  ins.rotation.y = -Math.PI / 2;
  root.add(ins);
  const insR = ins.clone();
  insR.position.x = 1.42;
  insR.rotation.y = Math.PI / 2;
  root.add(insR);

  const headLight = new THREE.PointLight(isAlly ? 0xffe9b5 : 0xff9b71, 0, 15);
  headLight.position.set(0, 1.4, -4.2);
  root.add(headLight);

  return { root, turret, barrel, muzzlePoint, wheels, headLight };
}

// 8. Realistic Articulated 3D Soldier (proportioned anatomy, tactical vest, goggles, NVG helmet & detailed rifle)
export function createSoldierModel(faction: Faction): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();

  const uniformMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x4b5e36 : 0x5c4f42,
    roughness: 0.86,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x2f3825 : 0x322b26,
    roughness: 0.7,
    metalness: 0.18,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x3f4931 : 0x423830,
    roughness: 0.82,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc18a62, roughness: 0.78 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x221f1c, roughness: 0.82, metalness: 0.12 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.42, metalness: 0.72 });
  const patchMat = new THREE.MeshBasicMaterial({ color: isAlly ? 0xff9933 : 0x10b981 });

  // Pelvis / Tactical Belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.22, 10), vestMat);
  pelvis.position.y = 0.96;
  pelvis.scale.set(1.18, 1.0, 0.82);
  pelvis.castShadow = true;
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.34), gloveMat);
  belt.position.y = 1.02;
  root.add(belt);

  // Side hip holster / pouches
  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.16), gloveMat);
  holster.position.set(0.29, 0.9, 0.02);
  root.add(holster);

  // Upper Torso Group
  const torso = new THREE.Group();
  torso.position.y = 1.32;

  // Tapered athletic chest
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.62, 10), uniformMat);
  chest.scale.set(1.18, 1.0, 0.74);
  chest.castShadow = true;
  torso.add(chest);

  // Sculpted Plate Carrier Vest + Shoulder Straps
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.36), vestMat);
  vest.position.y = 0.03;
  vest.castShadow = true;
  torso.add(vest);

  for (const sx of [-0.17, 0.17]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.38), vestMat);
    strap.position.set(sx, 0.28, 0);
    torso.add(strap);
  }

  // Front Ammo Mag Pouches (3x)
  for (const px of [-0.15, 0, 0.15]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.1), pouchMat);
    pouch.position.set(px, -0.08, -0.2);
    torso.add(pouch);
  }

  // Faction Shoulder/Chest Patch
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.03), patchMat);
  patch.position.set(-0.14, 0.14, -0.19);
  torso.add(patch);

  // Tactical Backpack + Comms Antenna
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.2), pouchMat);
  pack.position.set(0, 0.05, 0.26);
  pack.castShadow = true;
  torso.add(pack);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.5, 5), gunMat);
  ant.position.set(0.12, 0.42, 0.24);
  torso.add(ant);

  // Neck + Sculpted Rounded Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 8), skinMat);
  neck.position.y = 0.36;
  torso.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
  head.scale.set(0.92, 1.08, 1.0);
  head.position.y = 0.54;
  head.castShadow = true;
  torso.add(head);

  // Ballistic Helmet + NVG Mount + Tactical Goggles
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), vestMat);
  helmet.position.y = 0.565;
  helmet.scale.set(0.98, 1.02, 1.08);
  helmet.castShadow = true;
  torso.add(helmet);

  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.07), gunMat);
  nvgMount.position.set(0, 0.63, -0.21);
  torso.add(nvgMount);

  const goggles = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.085, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.18, metalness: 0.85 })
  );
  goggles.position.set(0, 0.56, -0.155);
  torso.add(goggles);

  // Articulated Rounded Arms (Shoulder cap -> Upper arm -> Forearm -> Gloved Hand)
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 0.22, 0);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 8), uniformMat);
    arm.add(sh);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.32, 8), uniformMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    arm.add(upper);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 7), pouchMat);
    elbow.position.y = -0.32;
    arm.add(elbow);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.28, 8), uniformMat);
    fore.position.set(0, -0.46, -0.02);
    fore.rotation.x = 0.18;
    arm.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 7), gloveMat);
    hand.position.set(0, -0.6, -0.05);
    arm.add(hand);
    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Detailed Tactical Assault Rifle (stock, receiver, mag, handguard, red-dot optic, barrel, suppressor)
  const gunGroup = new THREE.Group();
  gunGroup.position.set(-0.08, -0.52, -0.25);

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.42), gunMat);
  gunGroup.add(receiver);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.24), vestMat);
  stock.position.set(0, -0.01, 0.3);
  gunGroup.add(stock);
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.095, 0.28), vestMat);
  handguard.position.set(0, 0.0, -0.32);
  gunGroup.add(handguard);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.34, 8), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, -0.58);
  gunGroup.add(barrel);
  const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), gloveMat);
  suppressor.rotation.x = Math.PI / 2;
  suppressor.position.set(0, 0.015, -0.78);
  gunGroup.add(suppressor);
  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.12), gloveMat);
  optic.position.set(0, 0.095, -0.02);
  gunGroup.add(optic);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.22, 0.085), gloveMat);
  mag.position.set(0, -0.14, -0.1);
  mag.rotation.x = 0.2;
  gunGroup.add(mag);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.015, -0.88);
  gunGroup.add(muzzlePoint);

  rightArm.add(gunGroup);
  rightArm.rotation.x = 1.52;
  leftArm.rotation.x = 1.25;
  leftArm.rotation.z = -0.25;
  torso.add(leftArm, rightArm);
  root.add(torso);

  // Articulated Rounded Legs (Thigh -> Knee pad -> Shin -> Combat Boot)
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.145, 0.9, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.092, 0.44, 8), uniformMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    leg.add(thigh);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.088, 7, 7), vestMat);
    knee.position.set(0, -0.43, -0.03);
    leg.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.36, 8), uniformMat);
    shin.position.y = -0.6;
    shin.castShadow = true;
    leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.28), bootMat);
    boot.position.set(0, -0.82, -0.04);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  root.scale.setScalar(1.36);
  return { root, torso, leftArm, rightArm, leftLeg, rightLeg, muzzlePoint };
}

// 9. Common Civilian Vehicle (Sedan, Taxi, Delivery Van, City Bus)
const CAR_COLORS = [0xd93829, 0x2563eb, 0xe5e7eb, 0x16a34a, 0x64748b, 0xf97316, 0x0ea5e9];

export function createCivilianCarModel(kind: CivCarKind, seed = 0): ModelParts {
  const root = new THREE.Group();
  const bodyColor = kind === 'taxi' ? 0xfacc15 : kind === 'van' ? 0xf1f5f9 : kind === 'bus' ? 0x1d4ed8 : CAR_COLORS[seed % CAR_COLORS.length];
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.34, metalness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.14, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.85 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 10);
  wGeo.rotateZ(Math.PI / 2);

  if (kind === 'bus') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.7, 8.8), bodyMat);
    body.position.y = 1.9; body.castShadow = true; body.receiveShadow = true;
    root.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.36, 8.84), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    stripe.position.y = 1.5;
    root.add(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.9, 7.6), glassMat);
    win.position.y = 2.45;
    root.add(win);
    for (const s of [-1, 1]) {
      for (const z of [-2.8, 2.8]) {
        const w = new THREE.Mesh(wGeo, darkMat); w.position.set(s * 1.32, 0.45, z); w.scale.setScalar(1.2);
        root.add(w); wheels.push(w);
      }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.1), lightMat); hl.position.set(s * 0.9, 1.0, -4.42); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.1), tailMat); tl.position.set(s * 0.9, 1.1, 4.42); root.add(tl);
    }
  } else if (kind === 'van') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.05, 5.2), bodyMat);
    body.position.y = 1.48; body.castShadow = true; body.receiveShadow = true;
    root.add(body);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.3), glassMat);
    win.position.set(0, 1.9, -2.0);
    root.add(win);
    for (const s of [-1, 1]) {
      for (const z of [-1.6, 1.65]) {
        const w = new THREE.Mesh(wGeo, darkMat); w.position.set(s * 1.08, 0.42, z);
        root.add(w); wheels.push(w);
      }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.1), lightMat); hl.position.set(s * 0.78, 0.95, -2.62); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.1), tailMat); tl.position.set(s * 0.78, 1.05, 2.62); root.add(tl);
    }
  } else {
    // Sedan / Yellow-Top Taxi
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.85, 4.4), bodyMat);
    lower.position.y = 0.82; lower.castShadow = true; lower.receiveShadow = true;
    root.add(lower);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 2.25), bodyMat);
    cabin.position.set(0, 1.54, 0.15); cabin.castShadow = true;
    root.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.56, 2.0), glassMat);
    glass.position.set(0, 1.52, 0.15);
    root.add(glass);
    if (kind === 'taxi') {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.34), new THREE.MeshBasicMaterial({ color: 0xfff59d }));
      sign.position.set(0, 2.02, 0.1);
      root.add(sign);
    }
    for (const s of [-1, 1]) {
      for (const z of [-1.32, 1.32]) {
        const w = new THREE.Mesh(wGeo, darkMat); w.position.set(s * 1.02, 0.42, z);
        root.add(w); wheels.push(w);
      }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), lightMat); hl.position.set(s * 0.72, 0.85, -2.22); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), tailMat); tl.position.set(s * 0.72, 0.85, 2.22); root.add(tl);
    }
  }

  return { root, wheels };
}

// 10. Common Person / Pedestrian (everyday colorful clothing)
const SHIRT_COLORS = [0xe11d48, 0x2563eb, 0xf59e0b, 0x10b981, 0xf8fafc, 0x7c3aed, 0x06b6d4, 0xf97316];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x475569, 0x3f3f46, 0x1e3a8a];

export function createPedestrianModel(seed = 0): ModelParts {
  const root = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: SHIRT_COLORS[seed % SHIRT_COLORS.length], roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: PANTS_COLORS[seed % PANTS_COLORS.length], roughness: 0.92 });
  const skinMat = new THREE.MeshStandardMaterial({ color: seed % 2 === 0 ? 0xc68e63 : 0xa6704b, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x26211d, roughness: 0.85 });

  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.18, 8), pantsMat);
  hips.position.y = 0.92;
  hips.scale.set(1.15, 1.0, 0.8);
  root.add(hips);

  const torso = new THREE.Group();
  torso.position.y = 1.24;
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 10), shirtMat);
  chest.scale.set(1.14, 1.0, 0.72);
  chest.castShadow = true;
  torso.add(chest);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 8), skinMat);
  neck.position.y = 0.36;
  torso.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 10), skinMat);
  head.scale.set(0.92, 1.06, 1.0);
  head.position.y = 0.52; head.castShadow = true;
  torso.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.172, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 0.54;
  torso.add(hair);

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.3, 0.2, 0);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.082, 7, 7), shirtMat);
    arm.add(sh);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.26, 7), shirtMat);
    sleeve.position.y = -0.14;
    arm.add(sleeve);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.28, 7), skinMat);
    fore.position.y = -0.39;
    arm.add(fore);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torso.add(leftArm, rightArm);
  root.add(torso);

  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, 0.88, 0);
    const legC = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.78, 8), pantsMat);
    legC.position.y = -0.38; legC.castShadow = true;
    leg.add(legC);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), shoeMat);
    shoe.position.set(0, -0.82, -0.04);
    leg.add(shoe);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  root.scale.setScalar(1.26);
  return { root, torso, leftArm, rightArm, leftLeg, rightLeg };
}

// 11. CID Objective: Glowing Evidence / Intel Briefcase + Sky Beacon
export function createIntelCaseModel(): THREE.Group {
  const g = new THREE.Group();
  const caseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.05, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.75, roughness: 0.28, metalness: 0.5 })
  );
  caseMesh.castShadow = true;
  g.add(caseMesh);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  handle.position.y = 0.62;
  g.add(handle);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.14, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.9;
  g.add(ring);
  // Subtle tall sky beacon so CID clues are easy to spot
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.7, 36, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 18;
  g.add(beam);
  return g;
}

// 12. CID Objective: Informant / Rescue Agent + Emerald Beacon
export function createInformantModel(): THREE.Group {
  const g = new THREE.Group();
  const ped = createPedestrianModel(4);
  // Bright white jacket with hi-vis teal badge so unmistakably friendly/VIP
  g.add(ped.root);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.16, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.2;
  g.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.9, 42, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 21;
  g.add(beam);
  return g;
}

// 13. Military Dirt Bike / Trail Motorcycle (inspired by off-road combat bike!)
export function createDirtBikeModel(faction: Faction): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: isAlly ? 0x3b4827 : 0x4b4239, roughness: 0.55, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.85, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.28, metalness: 0.85 });

  // Knobby Front & Rear Wheels
  const wheels: THREE.Object3D[] = [];
  const wheelGeo = new THREE.TorusGeometry(0.46, 0.14, 8, 16);
  wheelGeo.rotateY(Math.PI / 2);
  const fWheel = new THREE.Mesh(wheelGeo, darkMat);
  fWheel.position.set(0, 0.52, -1.18); fWheel.castShadow = true; root.add(fWheel); wheels.push(fWheel);
  const rWheel = new THREE.Mesh(wheelGeo, darkMat);
  rWheel.position.set(0, 0.52, 1.12); rWheel.castShadow = true; root.add(rWheel); wheels.push(rWheel);

  // Chassis + Engine block
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.92), darkMat);
  engine.position.set(0, 0.72, 0.05); engine.castShadow = true; root.add(engine);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 1.65), frameMat);
  body.position.set(0, 1.12, 0.08); body.castShadow = true; root.add(body);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.95), darkMat);
  seat.position.set(0, 1.32, 0.38); root.add(seat);

  // Front Forks + Handlebars + Headlight
  for (const s of [-0.14, 0.14]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.15, 6), chromeMat);
    fork.position.set(s, 1.05, -0.94); fork.rotation.x = 0.36; root.add(fork);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), darkMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.56, -0.68); root.add(bar);
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.12), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  hl.position.set(0, 1.34, -0.98); root.add(hl);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.1), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  tl.position.set(0, 1.18, 1.12); root.add(tl);

  // Exhaust pipe
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.25, 8), chromeMat);
  pipe.rotation.x = Math.PI / 2 - 0.18; pipe.position.set(0.28, 0.88, 0.68); root.add(pipe);

  // Stylized Rider with backpack seated on bike (like screenshot 2!)
  const rider = createSoldierModel(faction);
  rider.root.scale.setScalar(1.08);
  rider.root.position.set(0, 0.62, 0.25);
  if (rider.leftLeg) rider.leftLeg.rotation.x = 0.9;
  if (rider.rightLeg) rider.rightLeg.rotation.x = 0.9;
  if (rider.leftArm) rider.leftArm.rotation.x = 1.1;
  if (rider.rightArm) rider.rightArm.rotation.x = 1.1;
  root.add(rider.root);

  const headLight = new THREE.PointLight(0xffe9b5, 0, 22);
  headLight.position.set(0, 1.4, -2.0); root.add(headLight);

  return { root, wheels, headLight };
}

// 14. Military Transport Cargo Plane (flies slowly overhead dropping red-smoke airdrops!)
export function createCargoPlaneModel(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.62, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 18, 12), bodyMat);
  fuselage.rotation.x = Math.PI / 2; fuselage.castShadow = true; g.add(fuselage);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.75, 12, 10), bodyMat);
  nose.scale.set(1, 0.95, 1.45); nose.position.z = -9; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(26, 0.55, 3.6), bodyMat);
  wing.position.set(0, 1.25, -0.6); wing.castShadow = true; g.add(wing);
  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 4.2), bodyMat);
  vTail.position.set(0, 3.1, 7.6); vTail.rotation.x = -0.25; g.add(vTail);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.35, 2.4), bodyMat);
  hTail.position.set(0, 5.2, 8.2); g.add(hTail);

  for (const x of [-8.2, -4.4, 4.4, 8.2]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 2.4, 8), darkMat);
    pod.rotation.x = Math.PI / 2; pod.position.set(x, 0.85, -1.8); g.add(pod);
  }
  return g;
}

// 15. Red-Smoke Supply Airdrop Crate (PUBG/Free Fire iconic blue-red crate!)
export function createAirdropCrateModel(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 3.2), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }));
  base.position.y = 1.3; base.castShadow = true; base.receiveShadow = true; g.add(base);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.65, 3.32), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48 }));
  lid.position.y = 2.65; lid.castShadow = true; g.add(lid);
  const band = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.25, 3.3), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
  band.position.y = 1.35; g.add(band);
  return g;
}

// 16. Moving Diesel Locomotive + 4 Passenger/Freight Coaches (Indian Railways inspired!)
export function createTrainModel(): { root: THREE.Group; smokePoint: THREE.Object3D } {
  const root = new THREE.Group();
  const locoMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48, metalness: 0.35 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
  const blueCoachMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.85 });

  // Locomotive (facing +X)
  const loco = new THREE.Group();
  const lBody = new THREE.Mesh(new THREE.BoxGeometry(14, 3.6, 3.3), locoMat);
  lBody.position.y = 2.4; lBody.castShadow = true; lBody.receiveShadow = true; loco.add(lBody);
  const lStripe = new THREE.Mesh(new THREE.BoxGeometry(14.1, 0.75, 3.36), creamMat);
  lStripe.position.y = 1.9; loco.add(lStripe);
  const lCab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.1, 3.2), locoMat);
  lCab.position.set(3.2, 2.7, 0); loco.add(lCab);
  const lWin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 2.5), glassMat);
  lWin.position.set(5.32, 3.6, 0); loco.add(lWin);
  // Cowcatcher nose
  const plow = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.2, 4), darkMat);
  plow.rotation.z = -Math.PI / 2; plow.position.set(7.6, 1.1, 0); loco.add(plow);
  // Glowing locomotive headlight (zero-cost emissive + glow sprite!)
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff7c2 }));
  hl.position.set(7.05, 3.3, 0); loco.add(hl);
  // Chimney exhaust
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.0, 8), darkMat);
  stack.position.set(-1.8, 4.5, 0); loco.add(stack);
  const smokePoint = new THREE.Object3D();
  smokePoint.position.set(-1.8, 5.2, 0); loco.add(smokePoint);

  // Wheel bogies
  for (const bx of [-4.5, 4.5]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 2.8), darkMat);
    bogie.position.set(bx, 0.65, 0); loco.add(bogie);
  }
  root.add(loco);

  // 4 Connected Passenger Coaches trailing behind (-X)
  for (let i = 1; i <= 4; i++) {
    const coach = new THREE.Group();
    coach.position.x = -i * 15.6;
    const cMat = i % 2 === 1 ? blueCoachMat : new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.5, 3.2), cMat);
    body.position.y = 2.35; body.castShadow = true; body.receiveShadow = true; coach.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.45, 3.35), darkMat);
    roof.position.y = 4.25; coach.add(roof);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(13.86, 0.42, 3.26), creamMat);
    stripe.position.y = 2.15; coach.add(stripe);
    // Warm lit passenger windows
    for (let wx = -5.2; wx <= 5.2; wx += 2.6) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 3.28), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
      w.position.set(wx, 2.95, 0); coach.add(w);
    }
    // Connector coupling
    const link = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 0.9), darkMat);
    link.position.set(7.6, 1.35, 0); coach.add(link);
    for (const bx of [-4.4, 4.4]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 2.7), darkMat);
      bogie.position.set(bx, 0.62, 0); coach.add(bogie);
    }
    root.add(coach);
  }

  return { root, smokePoint };
}

// 17. Police Patrol Van (white & navy with flashing red/blue siren bar!)
export function createPoliceVanModel(): ModelParts & { sirenRed: THREE.MeshBasicMaterial; sirenBlue: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.3 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.95, 5.1), whiteMat);
  body.position.y = 1.48; body.castShadow = true; body.receiveShadow = true; root.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.29, 0.45, 5.14), navyMat);
  stripe.position.y = 1.15; root.add(stripe);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 1.25), glassMat);
  windshield.position.set(0, 1.9, -2.02); root.add(windshield);
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 0.25), darkMat);
  bullbar.position.set(0, 0.88, -2.65); root.add(bullbar);

  // Flashing Red / Blue Roof Siren Bar
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.42), darkMat);
  barBase.position.set(0, 2.52, -0.6); root.add(barBase);
  const sirenRed = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  const sirenBlue = new THREE.MeshBasicMaterial({ color: 0x2288ff });
  const redL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.38), sirenRed);
  redL.position.set(-0.4, 2.66, -0.6); root.add(redL);
  const blueR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.38), sirenBlue);
  blueR.position.set(0.4, 2.66, -0.6); root.add(blueR);

  // Wheels
  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.32, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    for (const z of [-1.55, 1.65]) {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(s * 1.1, 0.44, z); root.add(w); wheels.push(w);
    }
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.1), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    hl.position.set(s * 0.78, 0.96, -2.58); root.add(hl);
  }

  return { root, wheels, sirenRed, sirenBlue };
}

// 18. Shopper carrying colorful market bags!
export function createShopperModel(seed = 0): ModelParts {
  const parts = createPedestrianModel(seed);
  const bagColors = [0xef4444, 0xfacc15, 0x10b981, 0x38bdf8, 0xf472b6];
  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.34, 0.26),
    new THREE.MeshStandardMaterial({ color: bagColors[seed % bagColors.length], roughness: 0.75 })
  );
  bag.position.set(0.1, -0.45, 0);
  if (parts.rightArm) parts.rightArm.add(bag);
  return parts;
}

// 19. Tactical Battle Royale Parachute Canopy (suspension ropes + striped canopy!)
export function createParachuteModel(): THREE.Group {
  const g = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.44),
    new THREE.MeshStandardMaterial({ color: 0xff9933, roughness: 0.72, side: THREE.DoubleSide })
  );
  canopy.position.y = 6.0;
  g.add(canopy);
  const stripe = new THREE.Mesh(
    new THREE.SphereGeometry(4.44, 14, 8, 0, Math.PI * 0.5, 0, Math.PI * 0.44),
    new THREE.MeshStandardMaterial({ color: 0x138808, roughness: 0.72, side: THREE.DoubleSide })
  );
  stripe.position.y = 6.0;
  g.add(stripe);
  const ropeMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const pts = [new THREE.Vector3(0, 1.8, 0), new THREE.Vector3(Math.cos(a) * 4.2, 6.2, Math.sin(a) * 4.2)];
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ropeMat));
  }
  return g;
}

// 20. Sleek Wide-Body Sports Car (inspired by reference bottom-left neon supercar!)
export function createSportsCarModel(faction: Faction): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x111827 : 0x991b1b,
    roughness: 0.2,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: isAlly ? 0x38bdf8 : 0xfacc15 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.92 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.82 });

  // Low aerodynamic chassis
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.62, 5.2), bodyMat);
  base.position.y = 0.58; base.castShadow = true; base.receiveShadow = true; root.add(base);
  // Cabin wedge
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.56, 2.3), glassMat);
  cabin.position.set(0, 1.05, 0.15); root.add(cabin);
  // Wide Rear Wing Spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.1, 0.55), bodyMat);
  wing.position.set(0, 1.28, 2.35); root.add(wing);
  for (const s of [-0.75, 0.75]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.35), darkMat);
    strut.position.set(s, 1.02, 2.3); root.add(strut);
  }
  // Glowing Neon LED Taillight Bar + Headlights + Underglow Strip
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.1), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
  tailBar.position.set(0, 0.68, 2.62); root.add(tailBar);
  for (const s of [-0.85, 0.85]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.1), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
    hl.position.set(s, 0.62, -2.62); root.add(hl);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.8), accentMat);
    glow.position.set(s * 1.38, 0.28, 0); root.add(glow);
  }
  // 4 Sport Wheels
  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    for (const z of [-1.62, 1.62]) {
      const w = new THREE.Mesh(wGeo, darkMat); w.position.set(s * 1.18, 0.42, z); root.add(w); wheels.push(w);
    }
  }
  return { root, wheels };
}

// 21. Military River Patrol Speedboat (drivable in the central river!)
export function createSpeedboatModel(faction: Faction): ModelParts {
  const isAlly = faction === 'ally';
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x374151 : 0x4b3b34,
    roughness: 0.35,
    metalness: 0.45,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x6b7280 : 0x71645c,
    roughness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.14, metalness: 0.85, transparent: true, opacity: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.8 });

  // Main sleek hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 6.8), hullMat);
  hull.position.y = 0.4; hull.castShadow = true; root.add(hull);
  // Pointed bow cone
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.98, 2.4, 4), hullMat);
  bow.rotation.y = Math.PI / 4;
  bow.rotation.x = -Math.PI / 2;
  bow.scale.set(1.0, 1.0, 0.45);
  bow.position.set(0, 0.45, -4.5); root.add(bow);
  // Deck & console
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 5.2), deckMat);
  deck.position.set(0, 0.9, 0.2); root.add(deck);
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.1), darkMat);
  consoleBox.position.set(0, 1.35, -0.35); root.add(consoleBox);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 0.16), glassMat);
  windshield.position.set(0, 1.85, -0.78); windshield.rotation.x = -0.35; root.add(windshield);
  // Twin outboard engines
  for (const sx of [-0.65, 0.65]) {
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.95, 0.62), darkMat);
    motor.position.set(sx, 0.65, 3.6); root.add(motor);
  }
  // Navigation beacon
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: isAlly ? 0x38bdf8 : 0xff5533 }));
  nav.position.set(0, 2.35, -0.6); root.add(nav);

  return { root };
}
