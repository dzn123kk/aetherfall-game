import * as THREE from 'three';
import { paint, merge, T, wobble } from './Geo';

export interface Species { key: string; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry; wind: boolean; radius: number; shadow: boolean; emissive?: number }

function broadleaf(lo: boolean, c1: number, c2: number, trunk = 0x6b4a32) {
  const parts = [paint(T(new THREE.CylinderGeometry(0.25, 0.4, 4, lo ? 5 : 7), 0, 2, 0), trunk, 0x4a3222)];
  const blobs = lo ? [[0, 5.2, 0, 2.6]] : [[0, 5.4, 0, 2.3], [1.2, 4.6, 0.4, 1.6], [-1.1, 4.8, -0.5, 1.7], [0.2, 6.6, -0.2, 1.6], [-0.3, 4.6, 1.2, 1.4]];
  blobs.forEach(([x, y, z, r], i) => parts.push(paint(wobble(T(new THREE.IcosahedronGeometry(r, lo ? 0 : 1), x, y, z), 0.12, i), i % 2 ? c2 : c1, new THREE.Color(c1).multiplyScalar(0.6), 0.03)));
  return merge(parts);
}
function pine(lo: boolean, snow: boolean) {
  const parts = [paint(T(new THREE.CylinderGeometry(0.2, 0.35, 3, 5), 0, 1.5, 0), 0x5a3d28)];
  const tiers = lo ? 2 : 4;
  for (let i = 0; i < tiers; i++) {
    const r = 2.6 - i * (lo ? 1.0 : 0.55), y = 2.6 + i * (lo ? 2.2 : 1.35);
    const g = T(new THREE.ConeGeometry(r, 2.8, lo ? 6 : 8), 0, y, 0, 0, i * 0.7);
    parts.push(paint(g, snow ? 0xeaf2ff : 0x2f6a3a, snow ? 0x2c5a40 : 0x1e4a2a, 0.02));
  }
  return merge(parts);
}
function palm(lo: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const segs = lo ? 3 : 6;
  for (let i = 0; i < segs; i++) parts.push(paint(T(new THREE.CylinderGeometry(0.22, 0.28, 7 / segs + 0.1, 6), Math.sin(i / segs) * 0.9, i * 7 / segs + 0.6, 0, 0, 0, -0.08 * i), 0x9a7a52, 0x7a5a3a));
  const leaves = lo ? 4 : 7;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    const g = T(new THREE.ConeGeometry(0.6, 4.2, 4, 1), Math.cos(a) * 1.8 + 0.9, 6.8, Math.sin(a) * 1.8, Math.sin(a) * 1.25, -a, Math.cos(a) * -1.25 - 0.0);
    g.scale(1, 1, 1);
    parts.push(paint(g, 0x4c9a3a, 0x2e6a2a));
  }
  return merge(parts);
}
function cactus(lo: boolean) {
  const parts = [paint(T(new THREE.CapsuleGeometry(0.45, 3.2, 2, lo ? 5 : 8), 0, 2, 0), 0x4f8a3e, 0x3a6a2e)];
  if (!lo) {
    parts.push(paint(T(new THREE.CapsuleGeometry(0.3, 1.2, 2, 6), 0.8, 2.6, 0), 0x4f8a3e));
    parts.push(paint(T(new THREE.CapsuleGeometry(0.3, 0.9, 2, 6), -0.7, 2.0, 0), 0x4f8a3e));
    parts.push(paint(T(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 5), 0.5, 1.9, 0, 0, 0, Math.PI / 2), 0x4f8a3e));
    parts.push(paint(T(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 5), -0.45, 1.5, 0, 0, 0, Math.PI / 2), 0x4f8a3e));
  }
  return merge(parts);
}
function deadTree(lo: boolean, col = 0x5a4a52) {
  const parts = [paint(T(new THREE.CylinderGeometry(0.2, 0.45, 5, 5), 0, 2.5, 0, 0.05, 0, 0.08), col)];
  const n = lo ? 2 : 5;
  for (let i = 0; i < n; i++) {
    const a = i * 2.1;
    parts.push(paint(T(new THREE.CylinderGeometry(0.06, 0.15, 2.4, 4), Math.cos(a) * 0.8, 3.2 + i * 0.45, Math.sin(a) * 0.8, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9), col));
  }
  return merge(parts);
}
function willow(lo: boolean) {
  const parts = [paint(T(new THREE.CylinderGeometry(0.35, 0.6, 4, 6), 0, 2, 0), 0x3e3428)];
  parts.push(paint(wobble(T(new THREE.SphereGeometry(2.8, lo ? 6 : 10, lo ? 4 : 7, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 3.4, 0, 0, 0, 0, 1, 1.4, 1), 0.1), 0x4a6a3a, 0x2a3a22, 0.03));
  if (!lo) for (let i = 0; i < 6; i++) { const a = i; parts.push(paint(T(new THREE.ConeGeometry(0.6, 3.2, 4), Math.cos(a) * 2.2, 2.6, Math.sin(a) * 2.2, Math.PI), 0x3a5a30, 0x5a7a40)); }
  return merge(parts);
}
function rock(lo: boolean, col: number, seed: number) {
  return merge([paint(wobble(T(new THREE.DodecahedronGeometry(1.4, lo ? 0 : 1), 0, 0.5, 0, 0, 0, 0, 1.4, 0.8, 1.1), 0.18, seed), col, new THREE.Color(col).multiplyScalar(0.7), 0.04)]);
}
function bush(lo: boolean, c: number) {
  return merge([paint(wobble(T(new THREE.IcosahedronGeometry(1.1, lo ? 0 : 1), 0, 0.7, 0, 0, 0, 0, 1.2, 0.85, 1.2), 0.15), c, new THREE.Color(c).multiplyScalar(0.55), 0.03)]);
}
function crystal(lo: boolean, c: number) {
  const parts: THREE.BufferGeometry[] = [];
  const n = lo ? 2 : 4;
  for (let i = 0; i < n; i++) parts.push(paint(T(new THREE.OctahedronGeometry(0.6, 0), Math.cos(i * 1.7) * 0.5, 1.1 + i * 0.1, Math.sin(i * 1.7) * 0.5, Math.cos(i) * 0.3, i, Math.sin(i) * 0.3, 0.7, 2.6 - i * 0.3, 0.7), c, new THREE.Color(c).multiplyScalar(0.4)));
  return merge(parts);
}
function mushroom(lo: boolean) {
  const parts = [paint(T(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), 0, 0.6, 0), 0xddd0c0)];
  parts.push(paint(T(new THREE.SphereGeometry(0.7, lo ? 6 : 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.15, 0), 0x55aaff, 0x2266aa));
  return merge(parts);
}
function pillar(lo: boolean) {
  const parts = [paint(T(new THREE.CylinderGeometry(0.7, 0.8, 5 + (lo ? 0 : 0), lo ? 6 : 10), 0, 2.5, 0), 0xe8e2d4, 0xb8b2a4)];
  parts.push(paint(T(new THREE.BoxGeometry(2, 0.5, 2), 0, 0.25, 0), 0xd8d2c4));
  if (!lo) parts.push(paint(T(new THREE.BoxGeometry(1.8, 0.4, 1.8), 0, 5.2, 0, 0.1, 0.3, 0.12), 0xd8d2c4));
  return merge(parts);
}
export function grassGeo(col: number, tip: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.BufferGeometry();
    const a = (i / 5) * Math.PI, w = 0.09, h = 0.7 + (i % 3) * 0.18;
    const ox = Math.cos(a * 2.3) * 0.18, oz = Math.sin(a * 1.7) * 0.18;
    const c = Math.cos(a), s = Math.sin(a);
    const v = new Float32Array([ox - c * w, 0, oz - s * w, ox + c * w, 0, oz + s * w, ox + Math.cos(a + 1) * 0.12, h, oz + Math.sin(a + 1) * 0.12]);
    g.setAttribute('position', new THREE.BufferAttribute(v, 3));
    g.computeVertexNormals();
    parts.push(paint(g, tip, col));
  }
  const m = merge(parts);
  // grass normals point up for soft shading
  const n = m.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return m;
}
export function flowerGeo(c: number) {
  return merge([paint(T(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 3), 0, 0.25, 0), 0x3a7a2a), paint(T(new THREE.IcosahedronGeometry(0.12, 0), 0, 0.52, 0), c)]);
}

export const SPECIES: Record<string, Species> = {};
export function buildSpecies() {
  const add = (key: string, f: (lo: boolean) => THREE.BufferGeometry, radius: number, wind = true, shadow = true, emissive?: number) => {
    SPECIES[key] = { key, hi: f(false), lo: f(true), wind, radius, shadow, emissive };
  };
  add('oak', (lo) => broadleaf(lo, 0x4f9a3a, 0x6cb848), 0.6);
  add('oak2', (lo) => broadleaf(lo, 0x7aa83a, 0xa0c050), 0.6);
  add('pine', (lo) => pine(lo, false), 0.5);
  add('snowpine', (lo) => pine(lo, true), 0.5);
  add('palm', palm, 0.4);
  add('cactus', cactus, 0.6, false);
  add('dead', (lo) => deadTree(lo), 0.5, false);
  add('deadsand', (lo) => deadTree(lo, 0x8a6a4a), 0.5, false);
  add('willow', willow, 0.7);
  add('golden', (lo) => broadleaf(lo, 0xe6b840, 0xf4d070, 0xe8e0d0), 0.6);
  add('rock', (lo) => rock(lo, 0x8a8680, 1), 1.4, false);
  add('rocksand', (lo) => rock(lo, 0xc08a5a, 2), 1.4, false);
  add('rockice', (lo) => rock(lo, 0x9ab0c8, 3), 1.4, false);
  add('rockdark', (lo) => rock(lo, 0x4a4a48, 4), 1.4, false);
  add('bush', (lo) => bush(lo, 0x3f8a32), 0, true, false);
  add('bushdry', (lo) => bush(lo, 0x9a8a4a), 0, true, false);
  add('crystal', (lo) => crystal(lo, 0x7fe8ff), 0.5, false, false, 0x2aa8d8);
  add('crystalgold', (lo) => crystal(lo, 0xffe08a), 0.5, false, false, 0xb88a20);
  add('mushroom', mushroom, 0, false, false, 0x1a5aaa);
  add('pillar', pillar, 0.9, false);
}
// Region species tables: [key, weight]
export const REGION_FLORA: [string, number][][] = [
  [['oak', 5], ['oak2', 3], ['pine', 1.5], ['bush', 3], ['rock', 1]],
  [['snowpine', 5], ['pine', 1], ['rockice', 2], ['crystal', 0.4]],
  [['cactus', 3], ['deadsand', 1], ['rocksand', 3], ['bushdry', 2], ['palm', 0.6]],
  [['willow', 3], ['dead', 3], ['mushroom', 2], ['rockdark', 1.5], ['bush', 1]],
  [['golden', 4], ['oak', 2], ['pillar', 0.8], ['crystalgold', 0.6], ['rock', 1], ['bush', 2]],
];
export const REGION_DENSITY = [1.0, 0.7, 0.35, 0.9, 0.75];
export const GRASS_COLORS = [[0x2e6a1e, 0x8ad04a], [0x6a7a8a, 0xdde8f0], [0x8a6a3a, 0xd8b870], [0x2a3a1e, 0x6a8a3a], [0x4a7a2a, 0xd8d070]];
export const GRASS_DENSITY = [1, 0.15, 0.12, 0.8, 0.9];
