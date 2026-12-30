import * as THREE from 'three';
import { ProceduralTextures } from './textures';

/**
 * Procedural 3D Modeling Library
 * Generates beveled extrusions, lathed domes/dishes, and noise-displaced organic geometry.
 */

function pseudoNoise3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

/**
 * Extruded & beveled concrete Jersey highway barrier profile.
 */
export function createJerseyBarrierGeometry(length = 4.2): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, 0);
  shape.lineTo(0.42, 0);
  shape.lineTo(0.38, 0.26);
  shape.lineTo(0.16, 0.78);
  shape.lineTo(0.13, 1.18);
  shape.lineTo(-0.13, 1.18);
  shape.lineTo(-0.16, 0.78);
  shape.lineTo(-0.38, 0.26);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -length / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lathed parabolic radar / satellite dish geometry.
 */
export function createRadarDishGeometry(radius = 2.6): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = t * radius;
    const y = t * t * (radius * 0.42);
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lathed industrial fuel/water silo dome geometry.
 */
export function createSiloGeometry(radius = 3.2, height = 7.2): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius, height * 0.72),
    new THREE.Vector2(radius * 0.92, height * 0.84),
    new THREE.Vector2(radius * 0.65, height * 0.94),
    new THREE.Vector2(radius * 0.28, height * 0.99),
    new THREE.Vector2(0, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organically displaced boulder geometry using deterministic 3D vertex noise.
 */
export function createProceduralBoulderGeometry(radius = 2.1, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 1.15 + v.z * 0.9) * Math.cos(v.y * 1.35);
    const n2 = pseudoNoise3(v.x * 0.6, v.y * 0.6, v.z * 0.6) * 0.22;
    const flatten = v.y < 0 ? 0.58 : 1.0;
    const scale = 0.82 + n1 * 0.16 + n2;
    pos.setXYZ(i, v.x * scale, v.y * scale * flatten, v.z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extruded fortified bunker arch shell.
 */
export function createBunkerArchGeometry(width = 9.5, height = 4.6, depth = 7.5): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(-width / 2, height * 0.48);
  shape.quadraticCurveTo(-width / 2, height, 0, height);
  shape.quadraticCurveTo(width / 2, height, width / 2, height * 0.48);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2 - 1.1, 0);
  shape.lineTo(width / 2 - 1.1, height * 0.46);
  shape.quadraticCurveTo(width / 2 - 1.1, height - 1.0, 0, height - 1.0);
  shape.quadraticCurveTo(-width / 2 + 1.1, height - 1.0, -width / 2 + 1.1, height * 0.46);
  shape.lineTo(-width / 2 + 1.1, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.16,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Complete procedural Satellite Comm Station with PBR materials, rotating lathed dish & emissive beacons.
 */
export function createProceduralCommStation(
  tex: ProceduralTextures,
  isAlly: boolean
): { group: THREE.Group; dishPivot: THREE.Object3D; beaconMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({
    map: tex.concrete,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRoughness,
    roughness: 0.88,
    metalness: 0.08,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: tex.metalPanel,
    normalMap: tex.metalNormal,
    roughnessMap: tex.metalRoughness,
    color: isAlly ? 0x9aa7b4 : 0x8f7e75,
    roughness: 0.42,
    metalness: 0.72,
  });
  const accentColor = isAlly ? 0x38bdf8 : 0xff5533;
  const beaconMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 2.6,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Procedural reinforced bunker base arch
  const arch = new THREE.Mesh(createBunkerArchGeometry(8.4, 3.8, 6.2), concreteMat);
  arch.castShadow = true;
  arch.receiveShadow = true;
  group.add(arch);

  // Lathed fuel/cooling silo beside arch
  const silo = new THREE.Mesh(createSiloGeometry(2.1, 5.8), metalMat);
  silo.position.set(5.6, 0, -0.5);
  silo.castShadow = true;
  silo.receiveShadow = true;
  group.add(silo);

  // Emissive status ring around silo
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.09, 8, 28), beaconMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(5.6, 4.1, -0.5);
  group.add(ring);

  // Pedestal & rotating parabolic dish
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 2.8, 12), metalMat);
  pedestal.position.set(0, 4.8, 0);
  pedestal.castShadow = true;
  group.add(pedestal);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 6.4, 0);

  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    normalMap: tex.metalNormal,
    roughness: 0.28,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });
  const dish = new THREE.Mesh(createRadarDishGeometry(2.7), dishMat);
  dish.rotation.x = Math.PI * 0.34;
  dish.castShadow = true;
  dishPivot.add(dish);

  // Feedhorn mast + glowing emitter tip
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.9, 8), metalMat);
  horn.position.set(0, 0.7, 0.95);
  horn.rotation.x = Math.PI * 0.34;
  dishPivot.add(horn);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), beaconMat);
  tip.position.set(0, 1.18, 1.72);
  dishPivot.add(tip);

  group.add(dishPivot);

  return { group, dishPivot, beaconMat };
}
