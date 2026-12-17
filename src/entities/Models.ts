import * as THREE from 'three';
import { HumanoidRig, QuadRig } from './Rig';
import { toon, glow } from '../world/Materials';

export interface HumanSpec {
  skin?: number; hair?: number; hairStyle?: 'spiky' | 'long' | 'bun' | 'none' | 'short';
  coat?: number; coat2?: number; pants?: number; boots?: number; trim?: number;
  armor?: number; helmet?: 'none' | 'hood' | 'helm' | 'horned' | 'skull' | 'crown' | 'turban' | 'mask' | 'visor';
  eyes?: number; eyeGlow?: boolean; cape?: number; scarf?: number; bulk?: number; skirt?: boolean; height?: number; pads?: boolean; beard?: number; hero?: boolean;
}
const cap = (r: number, l: number, seg = 6) => new THREE.CapsuleGeometry(r, l, 3, seg);
function mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o;
}

export function buildHumanoid(spec: HumanSpec, scale = 1) {
  const rig = new HumanoidRig(scale);
  const bulk = spec.bulk ?? 1;
  const skin = toon(spec.skin ?? 0xf2d2b8, { rim: 0.3 });
  const coat = toon(spec.coat ?? 0x2a3a6a, { rim: 0.35 });
  const coat2 = toon(spec.coat2 ?? 0xe8e4dc, { rim: 0.3 });
  const pants = toon(spec.pants ?? 0x2a2a34);
  const boots = toon(spec.boots ?? 0x3a2a22);
  const trim = toon(spec.trim ?? 0xd8b050, { rim: 0.5, emissive: spec.trim ?? 0xd8b050, emissiveIntensity: 0.15 });
  const armor = spec.armor !== undefined ? toon(spec.armor, { rim: 0.6 }) : null;
  // torso
  mesh(new THREE.BoxGeometry(0.3 * bulk, 0.18, 0.2), pants, rig.hips, 0, -0.02, 0);
  mesh(new THREE.CylinderGeometry(0.15 * bulk, 0.14 * bulk, 0.26, 8), coat2, rig.spine, 0, 0.1, 0);
  mesh(new THREE.CylinderGeometry(0.19 * bulk, 0.15 * bulk, 0.32, 8), armor ?? coat, rig.chest, 0, 0.08, 0);
  mesh(new THREE.BoxGeometry(0.06, 0.3, 0.02), trim, rig.chest, 0, 0.08, 0.17 * bulk);
  mesh(new THREE.CylinderGeometry(0.155 * bulk, 0.155 * bulk, 0.05, 10), trim, rig.spine, 0, -0.02, 0);
  if (spec.skirt !== false) {
    const sk = mesh(new THREE.CylinderGeometry(0.16 * bulk, 0.3 * bulk, 0.48, 10, 1, true), coat, rig.hips, 0, -0.22, -0.01);
    (sk.material as THREE.Material).side = THREE.DoubleSide;
  }
  mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 6), skin, rig.neck, 0, 0, 0);
  // head
  mesh(new THREE.SphereGeometry(0.135, 14, 12), skin, rig.head, 0, 0.1, 0.0);
  const eyeM = spec.eyeGlow ? glow(spec.eyes ?? 0xff3020) : toon(spec.eyes ?? 0x2a3a5a, { rim: 0 });
  mesh(new THREE.BoxGeometry(0.035, 0.045, 0.02), eyeM, rig.head, -0.05, 0.11, 0.125);
  mesh(new THREE.BoxGeometry(0.035, 0.045, 0.02), eyeM, rig.head, 0.05, 0.11, 0.125);
  const hair = toon(spec.hair ?? 0x2a2a3a, { rim: 0.5 });
  const hs = spec.hairStyle ?? 'spiky';
  if (hs !== 'none') {
    mesh(new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, rig.head, 0, 0.12, -0.012);
    if (hs === 'spiky' || hs === 'short') {
      const n = hs === 'spiky' ? 7 : 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        mesh(new THREE.ConeGeometry(0.05, 0.16, 5), hair, rig.head, Math.sin(a) * 0.1, 0.2, Math.cos(a) * 0.1 - 0.02, Math.cos(a) * 0.9 - 0.3, 0, -Math.sin(a) * 0.9);
      }
      mesh(new THREE.ConeGeometry(0.045, 0.14, 4), hair, rig.head, -0.06, 0.16, 0.12, 2.6, 0, 0.3);
      mesh(new THREE.ConeGeometry(0.045, 0.14, 4), hair, rig.head, 0.04, 0.16, 0.13, 2.7, 0, -0.2);
    }
    if (hs === 'long') { mesh(new THREE.BoxGeometry(0.26, 0.42, 0.08), hair, rig.head, 0, -0.08, -0.1, 0.1); }
    if (hs === 'bun') { mesh(new THREE.SphereGeometry(0.07, 8, 8), hair, rig.head, 0, 0.22, -0.1); mesh(new THREE.BoxGeometry(0.24, 0.3, 0.06), hair, rig.head, 0, -0.02, -0.11); }
  }
  if (spec.beard !== undefined) mesh(new THREE.ConeGeometry(0.09, 0.18, 6), toon(spec.beard), rig.head, 0, -0.02, 0.09, Math.PI + 0.3);
  const hm = toon(spec.armor ?? spec.coat ?? 0x555555, { rim: 0.6 });
  switch (spec.helmet) {
    case 'hood': { const h = mesh(new THREE.SphereGeometry(0.175, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), coat, rig.head, 0, 0.1, -0.02); (h.material as THREE.Material).side = THREE.DoubleSide; mesh(new THREE.ConeGeometry(0.1, 0.2, 6), coat, rig.head, 0, 0.12, -0.17, -1.2); break; }
    case 'helm': case 'visor': mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10), hm, rig.head, 0, 0.12, 0); mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), glow(0xffd070), rig.head, 0, 0.12, 0.15); mesh(new THREE.ConeGeometry(0.05, 0.14, 4), trim, rig.head, 0, 0.3, 0); break;
    case 'horned': mesh(new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hm, rig.head, 0, 0.11, 0); for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.04, 0.3, 6), toon(0xe8dcc0), rig.head, s * 0.17, 0.25, 0, 0, 0, -s * 0.7); break;
    case 'skull': mesh(new THREE.SphereGeometry(0.15, 10, 8), toon(0xd8d0c0), rig.head, 0, 0.11, 0.01); break;
    case 'crown': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; mesh(new THREE.ConeGeometry(0.03, 0.14, 4), trim, rig.head, Math.sin(a) * 0.12, 0.27, Math.cos(a) * 0.12); } mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 16), trim, rig.head, 0, 0.21, 0, Math.PI / 2); break;
    case 'turban': mesh(new THREE.TorusGeometry(0.12, 0.06, 8, 14), coat2, rig.head, 0, 0.2, 0, Math.PI / 2); mesh(new THREE.SphereGeometry(0.12, 10, 8), coat2, rig.head, 0, 0.24, 0); mesh(new THREE.BoxGeometry(0.22, 0.08, 0.04), coat, rig.head, 0, 0.04, 0.13); break;
    case 'mask': mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), toon(0xe8e0d0), rig.head, 0, 0.1, 0.13); break;
  }
  if (spec.hero) {
    // belt, buckle and pouch
    const leather = toon(0x3a2418, { rim: 0.3 });
    mesh(new THREE.CylinderGeometry(0.165 * bulk, 0.165 * bulk, 0.045, 12), leather, rig.hips, 0, 0.06, 0);
    mesh(new THREE.BoxGeometry(0.07, 0.06, 0.02), trim, rig.hips, 0, 0.06, 0.165 * bulk);
    mesh(new THREE.BoxGeometry(0.08, 0.09, 0.06), leather, rig.hips, 0.15 * bulk, 0.0, 0.06);
    // coat tails (two long flaps behind the hips)
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.13, 0.42, 0.025), coat, rig.hips, sx * 0.075, -0.2, -0.15, 0.12, 0, sx * 0.05);
    // collar
    mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.08, 10, 1, true), coat2, rig.chest, 0, 0.26, 0).material = toon(spec.coat2 ?? 0xe8e4dc, { rim: 0.3, side: THREE.DoubleSide });
    // asymmetric pauldron on the left shoulder
    const pm = armor ?? trim;
    mesh(new THREE.SphereGeometry(0.11 * bulk, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), pm, rig.upperArmL, 0.02, 0.03, 0, 0, 0, 0.35);
    mesh(new THREE.BoxGeometry(0.16, 0.025, 0.16), trim, rig.upperArmL, 0.03, -0.02, 0, 0, 0, 0.35);
    // chest strap holding the sheath
    mesh(new THREE.BoxGeometry(0.05, 0.42, 0.02), leather, rig.chest, 0, 0.06, 0.16 * bulk, 0, 0, 0.75);
    mesh(new THREE.BoxGeometry(0.05, 0.42, 0.02), leather, rig.chest, 0, 0.06, -0.16 * bulk, 0, 0, -0.75);
    // fringe
    if (hs !== 'none' && !spec.helmet) for (let i = -1; i <= 1; i++) mesh(new THREE.ConeGeometry(0.035, 0.12, 4), hair, rig.head, i * 0.055, 0.2, 0.115, 2.75, 0, -i * 0.25);
  }
  // arms
  for (const [ua, fa, hd, s] of [[rig.upperArmR, rig.foreArmR, rig.handR, -1], [rig.upperArmL, rig.foreArmL, rig.handL, 1]] as [THREE.Group, THREE.Group, THREE.Group, number][]) {
    mesh(cap(0.058 * bulk, 0.2), coat, ua, 0, -0.14, 0);
    mesh(cap(0.05 * bulk, 0.18), coat2, fa, 0, -0.13, 0);
    mesh(new THREE.CylinderGeometry(0.06 * bulk, 0.065 * bulk, 0.06, 8), trim, fa, 0, -0.22, 0);
    mesh(new THREE.SphereGeometry(0.05, 8, 6), skin, hd, 0, -0.01, 0.01);
    if (spec.pads || armor) mesh(new THREE.SphereGeometry(0.1 * bulk, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), armor ?? trim, ua, s * 0.02, 0.02, 0, 0, 0, s * 0.3);
  }
  // legs
  for (const [th, sn, ft] of [[rig.thighR, rig.shinR, rig.footR], [rig.thighL, rig.shinL, rig.footL]] as [THREE.Group, THREE.Group, THREE.Group][]) {
    mesh(cap(0.075 * bulk, 0.3), pants, th, 0, -0.22, 0);
    mesh(cap(0.062 * bulk, 0.3), boots, sn, 0, -0.22, 0);
    mesh(new THREE.BoxGeometry(0.1 * bulk, 0.08, 0.22), boots, ft, 0, -0.01, 0.05);
    if (armor) mesh(new THREE.BoxGeometry(0.1, 0.18, 0.06), armor, sn, 0, -0.12, 0.06);
  }
  if (spec.cape !== undefined) rig.addCape(3, 0.28, 0.36 * bulk, toon(spec.cape, { side: THREE.DoubleSide, rim: 0.3 }));
  if (spec.scarf !== undefined) {
    const sm = toon(spec.scarf, { rim: 0.4 });
    mesh(new THREE.TorusGeometry(0.09, 0.04, 6, 12), sm, rig.neck, 0, 0.0, 0, Math.PI / 2);
    // scarf tails as cape joints
    let parent: THREE.Object3D = rig.neck;
    for (let i = 0; i < 3; i++) {
      const j = new THREE.Group(); j.position.set(i === 0 ? 0.06 : 0, i === 0 ? 0 : -0.18, i === 0 ? -0.08 : 0); parent.add(j);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.02), sm); m.position.y = -0.09; m.castShadow = true; j.add(m);
      rig.capeJoints.push(j); parent = j;
    }
  }
  return rig;
}

export type WeaponKind = 'katana' | 'dual' | 'long' | 'great' | 'axe' | 'spear' | 'staff' | 'bow' | 'claw' | 'greataxe' | 'scythe' | 'mace';
export interface WeaponMesh { group: THREE.Group; length: number; edge?: THREE.Mesh }

function bladeGeo(len: number, w: number, curve = 0, tip = 0.15) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2 * 0.92, len * (1 - tip)); s.lineTo(w * 0.1, len); s.lineTo(w / 2, len * (1 - tip * 1.4)); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1, steps: 1, curveSegments: 1 });
  g.translate(0, 0, -0.009);
  g.rotateX(Math.PI / 2); // length -> +Z, width -> X, thickness -> Y
  if (curve) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setX(i, p.getX(i) - Math.pow(Math.max(0, z) / len, 2) * curve); } g.computeVertexNormals(); }
  return g;
}

export function buildWeapon(kind: WeaponKind, opts: { color?: number; glowColor?: number; scale?: number; model?: number } = {}): WeaponMesh {
  const g = new THREE.Group();
  const steel = toon(opts.color ?? 0xdfe6ee, { rim: 0.8, emissive: opts.glowColor ?? 0x000000, emissiveIntensity: opts.glowColor ? 0.25 : 0 });
  const grip = toon(0x3a2418); const gold = toon(0xd8b050, { rim: 0.6 });
  const gc = opts.glowColor;
  let len = 1;
  let edge: THREE.Mesh | undefined;
  const addEdge = (l: number, z0: number, y = 0.012, x = 0) => {
    if (!gc) return;
    edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, l), glow(gc, 0.9));
    edge.position.set(x, y, z0 + l / 2); g.add(edge);
  };
  const m = opts.model ?? 0;
  switch (kind) {
    case 'katana': case 'dual': case 'long': case 'great': {
      const L = { katana: 1.05, dual: 0.75, long: 1.15, great: 1.55 }[kind];
      const W = { katana: 0.05, dual: 0.07, long: 0.09, great: 0.2 }[kind];
      len = L + 0.1;
      const b = new THREE.Mesh(bladeGeo(L, W * (1 + m * 0.1), kind === 'katana' ? 0.07 : 0, kind === 'great' ? 0.12 : 0.18), steel);
      b.position.z = 0.1; b.castShadow = true; g.add(b);
      const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, kind === 'great' ? 0.36 : 0.22, 6), grip);
      gr.position.z = kind === 'great' ? -0.08 : -0.02; gr.rotation.x = Math.PI / 2; g.add(gr);
      const guard = kind === 'katana' ? new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10) : new THREE.BoxGeometry(kind === 'great' ? 0.45 : 0.26, 0.04, 0.04);
      const gm = new THREE.Mesh(guard, gold); gm.position.z = 0.09; if (kind === 'katana') gm.rotation.x = Math.PI / 2; g.add(gm);
      if (m === 2 || kind === 'great') { const r = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), glow(gc ?? 0x60e0ff)); r.position.z = 0.09; r.position.y = 0.03; g.add(r); }
      addEdge(L * 0.85, 0.12, 0.0, (W * (1 + m * 0.1)) / 2 + 0.004);
      break;
    }
    case 'axe': case 'greataxe': {
      const big = kind === 'greataxe';
      len = big ? 1.6 : 0.9;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), grip); h.rotation.x = Math.PI / 2; h.position.z = len / 2 - 0.15; g.add(h);
      const hd = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.45 : 0.22, big ? 0.45 : 0.22, 0.04, 12, 1, false, 0, Math.PI), steel);
      hd.rotation.set(0, 0, Math.PI / 2); hd.position.set(0.02, 0, len - 0.35); g.add(hd);
      addEdge(0.01, len - 0.3);
      break;
    }
    case 'spear': case 'scythe': {
      len = 2.0;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.0, 6), grip); h.rotation.x = Math.PI / 2; h.position.z = 0.6; g.add(h);
      if (kind === 'spear') { const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 4), steel); tip.rotation.x = Math.PI / 2; tip.position.z = 1.75; g.add(tip); }
      else { const bl = new THREE.Mesh(bladeGeo(0.9, 0.12, 0.35), steel); bl.rotation.set(0, Math.PI / 2, 0); bl.position.set(0, 0, 1.55); g.add(bl); }
      break;
    }
    case 'staff': {
      len = 1.6;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.6, 6), toon(0x4a3a5a)); h.rotation.x = Math.PI / 2; h.position.z = 0.5; g.add(h);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), glow(gc ?? 0xa060ff)); orb.position.z = 1.35; g.add(orb);
      break;
    }
    case 'bow': {
      len = 0.8;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 5, 16, Math.PI * 0.9), grip); arc.rotation.set(0, Math.PI / 2, Math.PI / 2 + Math.PI * 0.05); arc.position.z = -0.15; g.add(arc);
      break;
    }
    case 'claw': {
      len = 0.4;
      for (let i = -1; i <= 1; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.3, 4), steel); c.rotation.x = Math.PI / 2; c.position.set(i * 0.04, 0, 0.15); g.add(c); }
      break;
    }
    case 'mace': {
      len = 1.0;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), grip); h.rotation.x = Math.PI / 2; h.position.z = 0.3; g.add(h);
      const hd = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15), steel); hd.position.z = 0.8; g.add(hd);
      break;
    }
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  if (opts.scale) g.scale.setScalar(opts.scale);
  return { group: g, length: len * (opts.scale ?? 1), edge };
}

export interface QuadSpec { body: number; belly?: number; len?: number; height?: number; horns?: number; glowEyes?: number; mane?: number; kind?: 'wolf' | 'stag' | 'hound' | 'scarab' }
export function buildQuad(spec: QuadSpec, scale = 1) {
  const len = spec.len ?? 1.0, h = spec.height ?? 0.75;
  const rig = new QuadRig(scale, len, h);
  const bm = toon(spec.body, { rim: 0.45 });
  const belly = toon(spec.belly ?? spec.body);
  const kind = spec.kind ?? 'wolf';
  mesh(new THREE.CapsuleGeometry(kind === 'scarab' ? 0.35 : 0.22, len * 0.75, 4, 10), bm, rig.body, 0, 0, 0, Math.PI / 2);
  if (kind === 'scarab') mesh(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(spec.mane ?? 0x3a6a8a, { rim: 0.8 }), rig.body, 0, 0.05, 0, 0, 0, 0).scale.set(1, 0.6, len * 1.4);
  mesh(new THREE.CapsuleGeometry(0.12, 0.3, 3, 8), bm, rig.neck, 0, 0.12, 0.05, 0.6);
  mesh(new THREE.BoxGeometry(0.2, 0.2, 0.28), bm, rig.head, 0, 0, 0.05);
  mesh(new THREE.BoxGeometry(0.13, 0.08, 0.22), belly, rig.jaw, 0, -0.02, 0.1);
  mesh(new THREE.BoxGeometry(0.14, 0.09, 0.2), bm, rig.head, 0, 0.03, 0.25);
  if (kind !== 'stag') for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.05, 0.14, 4), bm, rig.head, s * 0.07, 0.15, -0.02);
  const eyeM = spec.glowEyes ? glow(spec.glowEyes) : toon(0x111111);
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.03, 0.03, 0.02), eyeM, rig.head, s * 0.07, 0.05, 0.19);
  if (spec.horns !== undefined) {
    const hm = toon(spec.horns, { rim: 0.6, emissive: spec.horns, emissiveIntensity: 0.4 });
    for (const s of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.45, 5), hm, rig.head, s * 0.08, 0.3, -0.05, -0.3, 0, -s * 0.4);
      mesh(new THREE.CylinderGeometry(0.01, 0.02, 0.25, 5), hm, rig.head, s * 0.2, 0.45, 0.0, 0.4, 0, -s * 1.0);
      mesh(new THREE.CylinderGeometry(0.01, 0.02, 0.22, 5), hm, rig.head, s * 0.12, 0.5, -0.12, -0.6, 0, -s * 0.3);
    }
  }
  if (spec.mane !== undefined && kind !== 'scarab') mesh(new THREE.ConeGeometry(0.2, 0.45, 6), toon(spec.mane, { rim: 0.6 }), rig.neck, 0, 0.18, -0.05, -0.8);
  rig.legs.forEach((lg) => {
    mesh(new THREE.CapsuleGeometry(kind === 'scarab' ? 0.04 : 0.06, h * 0.38, 2, 6), bm, lg.upper, 0, -h * 0.22, 0);
    mesh(new THREE.CapsuleGeometry(kind === 'scarab' ? 0.03 : 0.045, h * 0.38, 2, 6), belly, lg.lower, 0, -h * 0.22, 0);
  });
  rig.tail.forEach((t, i) => mesh(new THREE.CapsuleGeometry(0.05 - i * 0.012, 0.18, 2, 5), bm, t, 0, 0, -0.1, Math.PI / 2 - 0.2));
  return rig;
}
