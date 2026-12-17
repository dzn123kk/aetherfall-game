import * as THREE from 'three';
import { Terrain } from './Terrain';
import { Colliders } from '../core/Physics';
import { toon, glow } from './Materials';
import { roofGeo } from './Geo';
import { RNG } from '../core/math';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SETTLEMENTS, DUNGEON_ENTRANCES, WAYPOINTS, REGIONS, Settlement, SPIRE, WATERFALLS } from '../data/world';
import { REGION_ENEMIES, REGION_ELITES } from '../data/enemies';

export interface CampDef { id: string; x: number; z: number; region: number; enemies: string[]; level: number; beast: boolean }
export interface ChestSpec { id: string; x: number; z: number; tier: number; region: number }
export interface ShardSpec { id: string; x: number; y: number; z: number }

const STYLE: Record<string, { wall: number; wood: number; roof: number; roofType: 'gable' | 'dome' | 'flat' | 'cone' }> = {
  vale: { wall: 0xf0e8d8, wood: 0x6a4a2a, roof: 0xb84a3a, roofType: 'gable' },
  frost: { wall: 0x8a6a4a, wood: 0x4a3a2a, roof: 0xeaf2ff, roofType: 'gable' },
  desert: { wall: 0xe8c890, wood: 0xa87a4a, roof: 0xf0e0b0, roofType: 'dome' },
  marsh: { wall: 0x5a5040, wood: 0x3a3022, roof: 0x3a4a3a, roofType: 'cone' },
  ruins: { wall: 0xf4f0e8, wood: 0xd8b050, roof: 0x4a8ad8, roofType: 'dome' },
};

export class WorldContent {
  group = new THREE.Group();
  windowMat = toon(0xffd890, { emissive: 0xffb050, emissiveIntensity: 0.2, rim: 0 }) as THREE.MeshToonMaterial;
  waypointMeshes = new Map<string, { crystal: THREE.Mesh; rings: THREE.Group; light: THREE.PointLight }>();
  camps: CampDef[] = [];
  chests: ChestSpec[] = [];
  shards: ShardSpec[] = [];
  spireBarrier!: THREE.Mesh;
  spireCrystals: THREE.Mesh[] = [];
  entranceMarkers = new Map<string, THREE.Vector3>();
  portalMats: THREE.ShaderMaterial[] = [];
  constructor(public terrain: Terrain, public colliders: Colliders, scene: THREE.Scene) {
    scene.add(this.group);
    const rng = new RNG(2024);
    for (const s of SETTLEMENTS) this.buildSettlement(s, rng);
    for (const w of WAYPOINTS) this.buildWaypoint(w.id, w.x, w.z);
    for (const d of DUNGEON_ENTRANCES) this.buildEntrance(d.id, d.x, d.z);
    this.buildSpire();
    this.buildCastle();
    this.buildScatterRuins(rng);
    this.genCamps(rng);
    this.genChests(rng);
    this.genShards(rng);
    this.optimize();
  }
  /** Static batches grouped by spatial cell; culled by distance in update(). */
  cells: { g: THREE.Group; x: number; z: number }[] = [];
  private optimize() {
    const CELL = 160;
    const dynamic = new Set<THREE.Object3D>();
    for (const [, w] of this.waypointMeshes) { dynamic.add(w.crystal); w.rings.traverse((o) => dynamic.add(o)); }
    for (const c of this.spireCrystals) dynamic.add(c);
    dynamic.add(this.spireBarrier);
    this.group.updateMatrixWorld(true);
    const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; shadow: boolean; cell: string; cx: number; cz: number }>();
    const remove: THREE.Mesh[] = [];
    const wp = new THREE.Vector3();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || dynamic.has(m) || Array.isArray(m.material) || (m.material as THREE.Material).type === 'ShaderMaterial') return;
      m.getWorldPosition(wp);
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const big = m.geometry.boundingSphere!.radius * m.getWorldScale(new THREE.Vector3()).y > 30;
      const cx = Math.floor(wp.x / CELL), cz = Math.floor(wp.z / CELL);
      const cell = big ? 'always' : cx + ',' + cz;
      const mat = m.material as THREE.Material;
      const key = cell + '|' + mat.uuid + '|' + m.castShadow;
      let b = buckets.get(key);
      if (!b) { b = { mat, geos: [], shadow: m.castShadow, cell, cx: (cx + 0.5) * CELL, cz: (cz + 0.5) * CELL }; buckets.set(key, b); }
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.morphAttributes = {};
      g.applyMatrix4(m.matrixWorld);
      b.geos.push(g);
      remove.push(m);
    });
    for (const m of remove) { m.parent?.remove(m); }
    const cellGroups = new Map<string, { g: THREE.Group; x: number; z: number }>();
    for (const b of buckets.values()) {
      const merged = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.castShadow = b.shadow; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      let cg = cellGroups.get(b.cell);
      if (!cg) {
        cg = { g: new THREE.Group(), x: b.cx, z: b.cz };
        cellGroups.set(b.cell, cg); this.group.add(cg.g);
        if (b.cell !== 'always') this.cells.push(cg);
      }
      cg.g.add(mesh);
    }
    // prune now-empty groups
    const empties: THREE.Object3D[] = [];
    this.group.traverse((o) => { if (o !== this.group && o.type === 'Group' && o.children.length === 0) empties.push(o); });
    for (const e of empties) e.parent?.remove(e);
  }
  private cullT = 0;
  cullDistance = 520;
  h(x: number, z: number) { return this.terrain.getHeight(x, z); }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.group, ry = 0) {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  }
  private boxCol(x: number, z: number, w: number, d: number, y0: number, h: number, rot = 0) {
    const sw = rot % Math.PI === 0 ? w : d, sd = rot % Math.PI === 0 ? d : w;
    this.colliders.addBox({ minX: x - sw / 2, maxX: x + sw / 2, minZ: z - sd / 2, maxZ: z + sd / 2, bottom: y0 - 2, top: y0 + h });
  }
  buildHouse(style: string, x: number, z: number, rot: number, scale = 1, rng: RNG) {
    const st = STYLE[style];
    const g = new THREE.Group();
    const w = (6 + rng.next() * 3) * scale, d = (5 + rng.next() * 2) * scale, h = (3.6 + rng.next() * 1.4) * scale;
    const y = this.h(x, z);
    const wall = toon(st.wall, { rim: 0.2 }), wood = toon(st.wood), roof = toon(st.roof, { rim: 0.3 });
    if (style === 'marsh') { for (const [px, pz] of [[-w / 2 + 0.3, -d / 2 + 0.3], [w / 2 - 0.3, -d / 2 + 0.3], [-w / 2 + 0.3, d / 2 - 0.3], [w / 2 - 0.3, d / 2 - 0.3]]) this.mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 6), wood, px, 1.2, pz, g); }
    const base = style === 'marsh' ? 1.6 : 0;
    this.mesh(new THREE.BoxGeometry(w, h, d), wall, 0, base + h / 2, 0, g);
    if (style === 'vale' || style === 'frost') {
      for (const sx of [-1, 1]) this.mesh(new THREE.BoxGeometry(0.25, h, 0.25), wood, sx * (w / 2 - 0.1), base + h / 2, d / 2 + 0.02, g);
      this.mesh(new THREE.BoxGeometry(w + 0.1, 0.25, 0.25), wood, 0, base + h * 0.55, d / 2 + 0.05, g);
    }
    // roof
    if (st.roofType === 'gable') { const r = this.mesh(roofGeo(w + 0.8, d + 1, h * 0.65), roof, 0, base + h, 0, g); r.rotation.y = Math.PI / 2; r.rotation.y = 0; }
    else if (st.roofType === 'dome') { this.mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof, 0, base + h, 0, g); this.mesh(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3), wood, 0, base + h, 0, g); }
    else if (st.roofType === 'cone') this.mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.75, h * 0.9, 6), roof, 0, base + h + h * 0.45, 0, g);
    // door & windows
    this.mesh(new THREE.BoxGeometry(1.2, 2.1, 0.12), wood, 0, base + 1.05, d / 2 + 0.06, g);
    for (const sx of [-1, 1]) this.mesh(new THREE.BoxGeometry(0.9, 0.9, 0.1), this.windowMat, sx * w * 0.3, base + h * 0.6, d / 2 + 0.05, g);
    this.mesh(new THREE.BoxGeometry(0.1, 0.9, 0.9), this.windowMat, w / 2 + 0.05, base + h * 0.6, 0, g);
    if (style === 'vale' || style === 'frost') this.mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), toon(0x6a6a6a), w * 0.3, base + h + h * 0.4, -d * 0.2, g);
    g.position.set(x, y - 0.1, z); g.rotation.y = rot;
    this.group.add(g);
    this.boxCol(x, z, w + 0.2, d + 0.2, y, h + base + 3, rot);
    return g;
  }
  private buildSettlement(s: Settlement, rng: RNG) {
    const n = s.houses;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3;
      const r = s.r * (0.62 + (i % 2) * 0.18);
      const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
      // face center with 90deg snapping
      const face = Math.atan2(s.x - x, s.z - z);
      const rot = Math.round(face / (Math.PI / 2)) * (Math.PI / 2);
      this.buildHouse(s.style, x, z, rot, 1 + (i === 0 ? 0.4 : 0), rng);
    }
    const y = this.h(s.x, s.z);
    // plaza: fountain/well
    const stone = toon(s.style === 'desert' ? 0xd8b880 : s.style === 'ruins' ? 0xf0ece0 : 0x8a8a8a, { rim: 0.3 });
    this.mesh(new THREE.CylinderGeometry(3, 3.2, 0.8, 20), stone, s.x, y + 0.4, s.z);
    const water = this.mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.1, 20), toon(0x4aa8d8, { emissive: 0x104060, emissiveIntensity: 0.5 }), s.x, y + 0.75, s.z); water.castShadow = false;
    this.mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.6, 8), stone, s.x, y + 1.6, s.z);
    this.mesh(new THREE.OctahedronGeometry(0.5), glow(0x80e8ff), s.x, y + 3.3, s.z);
    this.colliders.addCircle({ x: s.x, z: s.z, r: 3.2, top: y + 0.8 });
    // lanterns around plaza
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2; const lx = s.x + Math.cos(a) * 12, lz = s.z + Math.sin(a) * 12; const ly = this.h(lx, lz);
      this.mesh(new THREE.CylinderGeometry(0.08, 0.1, 3, 6), toon(0x3a3a3a), lx, ly + 1.5, lz);
      this.mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), this.windowMat, lx, ly + 3.1, lz);
    }
    // market stalls
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 1; const mx = s.x + Math.cos(a) * 20, mz = s.z + Math.sin(a) * 20; const my = this.h(mx, mz);
      const st = new THREE.Group(); st.position.set(mx, my, mz); st.rotation.y = Math.atan2(s.x - mx, s.z - mz);
      this.mesh(new THREE.BoxGeometry(3, 1, 1.4), toon(0x8a6a4a), 0, 0.5, 0, st);
      const cloth = [0xc84a3a, 0x3a7ac8, 0xe8c040][i];
      this.mesh(new THREE.BoxGeometry(3.4, 0.1, 2), toon(cloth, { rim: 0.3 }), 0, 2.4, 0.2, st).rotation.x = -0.2;
      for (const sx of [-1.5, 1.5]) this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5), toon(0x5a4a3a), sx, 1.2, 0.8, st);
      this.group.add(st);
    }
    if (s.style === 'frost') this.buildPalisade(s, 0x5a4a3a);
  }
  private buildPalisade(s: Settlement, col: number) {
    const m = toon(col);
    const n = 70;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (Math.abs(Math.sin(a - Math.PI / 2)) > 0.97 || Math.abs(Math.sin(a + Math.PI / 2)) > 0.97) continue; // gates north/south
      const x = s.x + Math.cos(a) * (s.r + 6), z = s.z + Math.sin(a) * (s.r + 6);
      const y = this.h(x, z);
      this.mesh(new THREE.CylinderGeometry(0.35, 0.4, 5, 6), m, x, y + 2.3, z);
      this.mesh(new THREE.ConeGeometry(0.36, 0.8, 6), m, x, y + 5.2, z);
      this.colliders.addCircle({ x, z, r: 0.7, top: y + 5 });
    }
  }
  private buildWaypoint(id: string, x: number, z: number) {
    const y = this.h(x, z);
    const stone = toon(0xb8b4a8, { rim: 0.3 });
    this.mesh(new THREE.CylinderGeometry(2.6, 3, 0.6, 8), stone, x, y + 0.3, z);
    this.mesh(new THREE.CylinderGeometry(1.6, 2, 0.5, 8), stone, x, y + 0.8, z);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; this.mesh(new THREE.BoxGeometry(0.5, 3.4, 0.5), stone, x + Math.cos(a) * 2.2, y + 1.7, z + Math.sin(a) * 2.2); }
    const crystal = this.mesh(new THREE.OctahedronGeometry(0.8, 0), toon(0x6a7080, { rim: 0.6 }), x, y + 3.2, z);
    crystal.scale.set(0.8, 1.6, 0.8);
    const rings = new THREE.Group(); rings.position.set(x, y + 3.2, z);
    for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.4, 0.05, 6, 32), glow(0x9fe8ff, 0.0)); r.rotation.x = Math.PI / 2 + i * 0.5; rings.add(r); }
    this.group.add(rings);
    const light = new THREE.PointLight(0x80e0ff, 0, 18, 2); light.position.set(x, y + 3.5, z); this.group.add(light);
    this.waypointMeshes.set(id, { crystal, rings, light });
    this.colliders.addCircle({ x, z, r: 2.2, top: y + 1 });
  }
  setWaypointActive(id: string, active: boolean) {
    const w = this.waypointMeshes.get(id); if (!w) return;
    w.crystal.material = active ? toon(0x60e8ff, { emissive: 0x30b8e0, emissiveIntensity: 1.2, rim: 0.8 }) : toon(0x6a7080, { rim: 0.6 });
    w.rings.children.forEach((r) => (((r as THREE.Mesh).material as THREE.MeshBasicMaterial) = glow(0x9fe8ff, active ? 0.8 : 0.0) as THREE.MeshBasicMaterial));
    w.light.intensity = active ? 40 : 0;
  }
  private portalMaterial(color: number) {
    const m = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main(){ vec2 c=vUv-0.5; float r=length(c); float a=atan(c.y,c.x); float sw=sin(a*5.0+r*20.0-uTime*3.0)*0.5+0.5; float m=smoothstep(0.5,0.1,r); vec3 col=mix(uColor*0.3,uColor*1.8,sw*m)+vec3(1.0)*smoothstep(0.12,0.0,r); gl_FragColor=vec4(col, m*0.9); }`,
    });
    this.portalMats.push(m);
    return m;
  }
  private buildEntrance(id: string, x: number, z: number) {
    const y = this.h(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); this.group.add(g);
    const P = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => this.mesh(geo, m, px, py, pz, g);
    this.entranceMarkers.set(id, new THREE.Vector3(x, y, z));
    const portal = (color: number, w = 3, h = 4.5) => { const p = P(new THREE.PlaneGeometry(w, h), this.portalMaterial(color), 0, h / 2 + 0.2, 0.3); p.castShadow = false; };
    switch (id) {
      case 'temple': {
        const st = toon(0x8a8a70, { rim: 0.3 }), moss = toon(0x4a7a3a);
        for (let i = 0; i < 4; i++) P(new THREE.BoxGeometry(22 - i * 4, 2.2, 18 - i * 3.5), i % 2 ? moss : st, 0, 1.1 + i * 2.2, -6 - i);
        for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) P(new THREE.CylinderGeometry(0.7, 0.8, 7, 10), st, sx * (3 + k * 3), 3.5, 3.5);
        P(new THREE.BoxGeometry(13, 1.2, 2.5), st, 0, 7.4, 3.5);
        P(new THREE.BoxGeometry(4, 5, 0.6), toon(0x1a1a14), 0, 2.5, 0.0);
        portal(0x80ff40);
        this.colliders.addBox({ minX: x - 11, maxX: x + 11, minZ: z - 16, maxZ: z + 0, bottom: y - 2, top: y + 9 });
        break;
      }
      case 'crystal': {
        const rk = toon(0x5a6a80, { rim: 0.3 });
        for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8); const r = P(new THREE.DodecahedronGeometry(3 + (i % 3), 0), rk, Math.cos(a) * 6, Math.sin(a) * 6, -1); r.rotation.set(i, i * 2, 0); }
        for (let i = 0; i < 7; i++) { const c = P(new THREE.OctahedronGeometry(1, 0), toon(0x80e8ff, { emissive: 0x30a8d8, emissiveIntensity: 1.2, rim: 0.8 }), (i - 3) * 2.2, 0.8, -2 + (i % 2) * 1.5); c.scale.set(0.7, 2.5 + (i % 3), 0.7); c.rotation.z = (i - 3) * 0.15; }
        portal(0x60e0ff, 4, 5);
        for (const sx of [-1, 1]) this.colliders.addCircle({ x: x + sx * 6, z: z - 1, r: 3, top: y + 8 });
        break;
      }
      case 'prison': {
        const ss = toon(0xc8a070, { rim: 0.3 });
        P(new THREE.BoxGeometry(14, 9, 6), ss, 0, 4.5, -3.5);
        for (const sx of [-1, 1]) { P(new THREE.CylinderGeometry(0.6, 1.2, 12, 4), ss, sx * 9, 6, 0); P(new THREE.OctahedronGeometry(0.6), glow(0xff8020), sx * 9, 12.4, 0); }
        P(new THREE.BoxGeometry(5, 6, 0.4), toon(0x2a2018), 0, 3, -0.4);
        for (let k = -2; k <= 2; k++) P(new THREE.CylinderGeometry(0.1, 0.1, 5.5, 6), toon(0x3a3a40, { rim: 0.6 }), k * 0.9, 2.8, 0.1);
        portal(0xff8020, 4, 5.5);
        this.colliders.addBox({ minX: x - 7, maxX: x + 7, minZ: z - 6.5, maxZ: z - 0.5, bottom: y - 2, top: y + 9 });
        break;
      }
      case 'castle': {
        portal(0xc040ff, 4, 6);
        break;
      }
      case 'sanctuary': {
        const mb = toon(0xf4f0e8, { rim: 0.4 }), gold = toon(0xd8b050, { emissive: 0x806020, emissiveIntensity: 0.4, rim: 0.6 });
        for (let i = 0; i < 5; i++) P(new THREE.BoxGeometry(12 - i, 0.5, 3), mb, 0, 0.25 + i * 0.5, 4 - i * 1.5);
        for (const sx of [-1, 1]) P(new THREE.CylinderGeometry(0.6, 0.7, 9, 12), mb, sx * 4, 2.5 + 4.5, -3);
        P(new THREE.TorusGeometry(4, 0.35, 8, 32, Math.PI), gold, 0, 11.4, -3);
        const halo = P(new THREE.TorusGeometry(2.4, 0.12, 6, 40), glow(0x40e0ff, 0.9), 0, 7, -3); halo.castShadow = false;
        const pp = P(new THREE.PlaneGeometry(6, 8), this.portalMaterial(0xfff0a0), 0, 6.5, -3); pp.castShadow = false;
        this.entranceMarkers.set(id, new THREE.Vector3(x, y, z - 3));
        break;
      }
      case 'labyrinth': {
        const rk = toon(0x2a2030, { rim: 0.5 });
        const ring = P(new THREE.TorusGeometry(3.6, 0.6, 8, 24), rk, 0, 4.4, 0);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; P(new THREE.OctahedronGeometry(0.5), glow(0xff4060), Math.cos(a) * 3.6, 4.4 + Math.sin(a) * 3.6, 0.2); }
        void ring;
        const pp = P(new THREE.CircleGeometry(3.2, 32), this.portalMaterial(0xff3060), 0, 4.4, 0.05); pp.castShadow = false;
        for (let i = 0; i < 5; i++) { const r = P(new THREE.DodecahedronGeometry(1 + i * 0.3, 0), rk, (i - 2) * 3, 0.5, -2); r.rotation.set(i, i, 0); }
        break;
      }
      case 'spire': break;
    }
  }
  private buildSpire() {
    const { x, z } = SPIRE;
    const y = this.h(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); this.group.add(g);
    const stone = toon(0x5a5060, { rim: 0.4 }), dark = toon(0x2a2030, { rim: 0.6, emissive: 0x200010, emissiveIntensity: 0.5 });
    const gold = toon(0xd8b050, { emissive: 0x604010, emissiveIntensity: 0.5, rim: 0.6 });
    let hh = 0;
    for (let i = 0; i < 9; i++) {
      const r0 = 14 - i * 1.3, r1 = 13 - i * 1.3, h = 13;
      const seg = this.mesh(new THREE.CylinderGeometry(r1, r0, h, 12), i % 2 ? dark : stone, 0, hh + h / 2, 0, g);
      seg.rotation.y = i * 0.3;
      this.mesh(new THREE.TorusGeometry(r1 + 0.2, 0.35, 6, 24), gold, 0, hh + h, 0, g).rotation.x = Math.PI / 2;
      hh += h;
    }
    // broken top: floating chunks
    for (let i = 0; i < 10; i++) { const c = this.mesh(new THREE.DodecahedronGeometry(1.5 + (i % 3), 0), dark, Math.cos(i) * 8, hh + 6 + i * 3, Math.sin(i * 1.7) * 8, g); c.rotation.set(i, i * 2, i); }
    // corruption crystals spiraling
    for (let i = 0; i < 26; i++) {
      const a = i * 0.7, r = 13 - i * 0.35; const c = this.mesh(new THREE.OctahedronGeometry(1.4, 0), toon(0xff2060, { emissive: 0xc01040, emissiveIntensity: 1.5, rim: 0.9 }), Math.cos(a) * r, 4 + i * 4.2, Math.sin(a) * r, g);
      c.scale.set(0.6, 2.2, 0.6); c.rotation.z = Math.cos(a) * 0.6; this.spireCrystals.push(c);
    }
    const beam = this.mesh(new THREE.CylinderGeometry(1.2, 4, 160, 16, 1, true), glow(0xff2060, 0.25), 0, hh + 60, 0, g); beam.castShadow = false;
    // entrance
    this.mesh(new THREE.BoxGeometry(6, 8, 2), dark, 0, 4, 13.5, g);
    const pp = this.mesh(new THREE.PlaneGeometry(4.5, 7), this.portalMaterial(0xff2060), 0, 3.8, 14.6, g); pp.castShadow = false;
    this.entranceMarkers.set('spire', new THREE.Vector3(x, y, z + 16));
    this.colliders.addCircle({ x, z, r: 14, top: y + 120 });
    // barrier dome
    this.spireBarrier = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: 0xff3080, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.spireBarrier.position.set(x, y, z); this.group.add(this.spireBarrier);
  }
  private buildCastle() {
    const cx = -60, cz = 780; const y = this.h(cx, cz);
    const g = new THREE.Group(); g.position.set(cx, y, cz); this.group.add(g);
    const st = toon(0x4a4050, { rim: 0.4 }), roof = toon(0x2a1a2a, { rim: 0.5 });
    const S = 26;
    const wall = (wx: number, wz: number, w: number, d: number) => { this.mesh(new THREE.BoxGeometry(w, 12, d), st, wx, 6, wz, g); this.colliders.addBox({ minX: cx + wx - w / 2, maxX: cx + wx + w / 2, minZ: cz + wz - d / 2, maxZ: cz + wz + d / 2, bottom: y - 2, top: y + 12 }); };
    wall(-S / 2 - 7, -S, S, 3); wall(S / 2 + 7, -S, S, 3); // north wall with gate gap
    wall(0, S, S * 2 + 3, 3); wall(-S, 0, 3, S * 2); wall(S, 0, 3, S * 2);
    for (const [tx, tz] of [[-S, -S], [S, -S], [-S, S], [S, S]]) {
      this.mesh(new THREE.CylinderGeometry(4, 4.5, 20, 12), st, tx, 10, tz, g); this.mesh(new THREE.ConeGeometry(5, 9, 12), roof, tx, 24.5, tz, g);
      this.mesh(new THREE.BoxGeometry(1, 1.4, 0.2), glow(0xc040ff), tx, 14, tz + (tz < 0 ? -4.4 : 4.4), g);
      this.colliders.addCircle({ x: cx + tx, z: cz + tz, r: 4.5, top: y + 20 });
    }
    // keep
    this.mesh(new THREE.BoxGeometry(18, 26, 16), st, 0, 13, 6, g); this.mesh(roofGeo(19, 17, 9), roof, 0, 26, 6, g);
    for (const sx of [-1, 1]) { this.mesh(new THREE.CylinderGeometry(2.5, 2.5, 34, 10), st, sx * 9, 17, -2, g); this.mesh(new THREE.ConeGeometry(3.2, 8, 10), roof, sx * 9, 38, -2, g); }
    this.colliders.addBox({ minX: cx - 11.5, maxX: cx + 11.5, minZ: cz - 4.5, maxZ: cz + 14, bottom: y - 2, top: y + 30 });
    // banners
    for (const sx of [-1, 1]) this.mesh(new THREE.PlaneGeometry(2, 6), toon(0x7a1a3a, { side: THREE.DoubleSide }), sx * 5, 16, -2.1, g);
    // gate door portal at keep
    const pp = this.mesh(new THREE.PlaneGeometry(4.5, 7), this.portalMaterial(0xc040ff), 0, 3.6, -2.1, g); pp.castShadow = false; pp.rotation.y = Math.PI;
    this.entranceMarkers.set('castle', new THREE.Vector3(cx, y, cz - 4));
    // graves outside
    const rng = new RNG(66);
    for (let i = 0; i < 40; i++) { const gx = cx + rng.range(-70, 70), gz = cz + rng.range(-90, -35); const gy = this.h(gx, gz); if (gy < 0.3) continue; this.mesh(new THREE.BoxGeometry(0.8, 1.2 + rng.next(), 0.25), toon(0x6a6a70), gx, gy + 0.6, gz).rotation.z = rng.range(-0.2, 0.2); }
  }
  private buildScatterRuins(rng: RNG) {
    const st = toon(0xd8d2c4, { rim: 0.3 }), st2 = toon(0x9a9488, { rim: 0.3 });
    let placed = 0;
    for (let i = 0; i < 400 && placed < 60; i++) {
      const x = rng.range(-950, 950), z = rng.range(-950, 950);
      const reg = this.terrain.regionAt(x, z);
      if (reg !== 4 && reg !== 0 && reg !== 2 && rng.chance(0.7)) continue;
      const y = this.h(x, z); if (y < 1) continue;
      if (this.terrain.slopeAt(x, z) > 0.2) continue;
      if (this.nearAny(x, z, 40)) continue;
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rng.next() * 6.28; this.group.add(g);
      const m = reg === 2 ? toon(0xd8b880, { rim: 0.3 }) : rng.chance(0.5) ? st : st2;
      const kind = rng.int(0, 3);
      if (kind === 0) { // arch
        for (const sx of [-1, 1]) this.mesh(new THREE.BoxGeometry(1.2, 6, 1.2), m, sx * 3, 3, 0, g);
        this.mesh(new THREE.BoxGeometry(7.5, 1.2, 1.4), m, 0, 6.4, 0, g);
        this.colliders.addCircle({ x: x - 3, z, r: 0.9, top: y + 6 }); this.colliders.addCircle({ x: x + 3, z, r: 0.9, top: y + 6 });
      } else if (kind === 1) { // broken wall
        for (let k = 0; k < 5; k++) this.mesh(new THREE.BoxGeometry(2, 1 + rng.next() * 4, 1), m, (k - 2) * 2, 1.5, 0, g);
      } else if (kind === 2) { // circle of pillars
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; this.mesh(new THREE.CylinderGeometry(0.6, 0.7, 2 + rng.next() * 5, 8), m, Math.cos(a) * 6, 2, Math.sin(a) * 6, g); }
        this.mesh(new THREE.CylinderGeometry(3, 3, 0.4, 16), m, 0, 0.2, 0, g);
      } else if (reg === 2) { // pyramid
        this.mesh(new THREE.ConeGeometry(14, 16, 4), toon(0xe0c090, { rim: 0.2 }), 0, 8, 0, g);
        this.colliders.addCircle({ x, z, r: 10, top: y + 14 });
      } else { this.mesh(new THREE.BoxGeometry(3, 8, 3), m, 0, 4, 0, g); this.mesh(new THREE.OctahedronGeometry(0.8), glow(0x40e0ff), 0, 9, 0, g); this.colliders.addCircle({ x, z, r: 2, top: y + 8 }); }
      placed++;
    }
  }
  nearAny(x: number, z: number, r: number) {
    for (const s of SETTLEMENTS) if (Math.hypot(x - s.x, z - s.z) < s.r + r) return true;
    for (const d of DUNGEON_ENTRANCES) if (Math.hypot(x - d.x, z - d.z) < r + (d.id === 'spire' ? 60 : 20)) return true;
    for (const w of WAYPOINTS) if (Math.hypot(x - w.x, z - w.z) < r * 0.5 + 8) return true;
    if (Math.hypot(x + 60, z - 780) < 80 + r) return true;
    return false;
  }
  validGround(x: number, z: number, maxSlope = 0.25) {
    const y = this.h(x, z);
    if (y < this.terrain.waterLevelAt(x, z) + 0.5) return false;
    if (Math.max(Math.abs(x), Math.abs(z)) > 940) return false;
    return this.terrain.slopeAt(x, z) < maxSlope;
  }
  private genCamps(rng: RNG) {
    let id = 0;
    const add = (x: number, z: number, region: number, enemies: string[], beast = false) => {
      const lvR = REGIONS[region].level;
      const d = Math.hypot(x - REGIONS[region].cx, z - REGIONS[region].cz);
      const level = Math.round(lvR[0] + (lvR[1] - lvR[0]) * Math.min(1, d / 600) * 0.6 + rng.next() * 2);
      this.camps.push({ id: 'camp' + id++, x, z, region, enemies, level: Math.max(1, level), beast });
      if (!beast) this.buildCampProps(x, z, region);
    };
    // fixed story camps
    add(110, 175, 0, ['thornling', 'thornling', 'thornling', 'thornling']);
    add(60, 130, 0, ['thornling', 'thornling', 'vale_wolf']);
    add(-90, 110, 0, ['brute', 'bandit', 'bandit']);
    add(-60, -520, 1, ['rime_knight', 'rime_knight', 'frost_wolf']);
    add(80, -600, 1, ['rime_knight', 'rime_knight', 'ice_wraith']);
    add(700, 60, 2, ['brass_sentinel', 'sand_raider', 'dune_archer']);
    add(120, 680, 3, ['hollow_soldier', 'hollow_soldier', 'bog_witch']);
    add(-40, 650, 3, ['hollow_soldier', 'hollow_soldier', 'hollow_soldier', 'grave_hound']);
    for (let r = 0; r < 5; r++) {
      let made = 0;
      for (let i = 0; i < 400 && made < 11; i++) {
        const reg = REGIONS[r];
        const a = rng.next() * Math.PI * 2, d = 60 + rng.next() * (r === 0 ? 280 : 300);
        const x = reg.cx + Math.cos(a) * d, z = reg.cz + Math.sin(a) * d;
        if (this.terrain.regionAt(x, z) !== r || !this.validGround(x, z, 0.2) || this.nearAny(x, z, 35)) continue;
        if (this.camps.some((c) => Math.hypot(c.x - x, c.z - z) < 70)) continue;
        if (r === 0 && Math.hypot(x - 190, z - 170) < 120 && made < 2) continue;
        const list = REGION_ENEMIES[r];
        const n = 2 + rng.int(1, 3);
        const en: string[] = [];
        const beastCamp = rng.chance(0.3);
        for (let k = 0; k < n; k++) en.push(beastCamp ? list.find((e) => e.includes('wolf') || e.includes('hound') || e === 'scarab' || e === 'thornling') ?? rng.pick(list) : rng.pick(list));
        if (rng.chance(0.22)) en.push(REGION_ELITES[r]);
        add(x, z, r, en, beastCamp);
        made++;
      }
    }
  }
  private buildCampProps(x: number, z: number, region: number) {
    const y = this.h(x, z);
    this.mesh(new THREE.CylinderGeometry(0.9, 1, 0.3, 10), toon(0x4a4a4a), x, y + 0.15, z);
    const fire = this.mesh(new THREE.ConeGeometry(0.5, 1.2, 6), glow(0xff7020, 0.9), x, y + 0.8, z); fire.castShadow = false;
    (fire as any).isFire = true;
    const tentCol = [0x8a6a4a, 0x6a7a8a, 0xc8a070, 0x3a3a3a, 0xd8d0c0][region];
    for (let i = 0; i < 2; i++) {
      const a = i * 2.4 + 0.5; const tx = x + Math.cos(a) * 6, tz = z + Math.sin(a) * 6;
      const t = this.mesh(new THREE.ConeGeometry(2.2, 3, 4), toon(tentCol, { rim: 0.2 }), tx, this.h(tx, tz) + 1.5, tz); t.rotation.y = a;
      this.colliders.addCircle({ x: tx, z: tz, r: 1.8, top: this.h(tx, tz) + 3 });
    }
  }
  private genChests(rng: RNG) {
    let id = 0;
    for (let r = 0; r < 5; r++) {
      let made = 0;
      for (let i = 0; i < 600 && made < 14; i++) {
        const reg = REGIONS[r];
        const a = rng.next() * Math.PI * 2, d = 30 + rng.next() * 330;
        const x = reg.cx + Math.cos(a) * d, z = reg.cz + Math.sin(a) * d;
        if (this.terrain.regionAt(x, z) !== r || !this.validGround(x, z, 0.3) || this.nearAny(x, z, 10)) continue;
        if (this.chests.some((c) => Math.hypot(c.x - x, c.z - z) < 50)) continue;
        this.chests.push({ id: 'wc' + id++, x, z, tier: rng.chance(0.15) ? 2 : rng.chance(0.35) ? 1 : 0, region: r });
        made++;
      }
    }
    // camp reward chests are spawned when camps are cleared (handled by game)
    // secret / hidden chests at notable spots
    const secret = (x: number, z: number) => { this.chests.push({ id: 'sc' + id++, x, z, tier: 3, region: this.terrain.regionAt(x, z) }); };
    for (const w of WATERFALLS) { secret(w.x + Math.sin(w.dir) * 4 + Math.cos(w.dir) * 9, w.z + Math.cos(w.dir) * 4 - Math.sin(w.dir) * 9); secret(w.x - Math.sin(w.dir) * 40 + 30 * Math.cos(w.dir), w.z - Math.cos(w.dir) * 40 - 30 * Math.sin(w.dir)); }
    // highest peaks in frost & ruins
    for (const r of [1, 4, 2]) {
      let best = { x: 0, z: 0, h: -1 };
      for (let i = 0; i < 3000; i++) { const x = REGIONS[r].cx + rng.range(-300, 300), z = REGIONS[r].cz + rng.range(-300, 300); if (Math.max(Math.abs(x), Math.abs(z)) > 860) continue; const h = this.h(x, z); if (h > best.h && this.terrain.regionAt(x, z) === r) best = { x, z, h }; }
      secret(best.x, best.z);
    }
    // small marsh islands
    for (let i = 0, n = 0; i < 2000 && n < 3; i++) { const x = rng.range(-250, 250), z = rng.range(450, 850); const h = this.h(x, z); if (h > 0.6 && h < 1.6 && this.h(x + 8, z) < 0 && this.h(x - 8, z) < 0) { secret(x, z); n++; } }
    // spire lake island shore
    secret(SPIRE.x + 34, SPIRE.z + 10);
  }
  private genShards(rng: RNG) {
    let id = 0;
    for (let r = 0; r < 5; r++) {
      let made = 0;
      for (let i = 0; i < 3000 && made < 8; i++) {
        const x = REGIONS[r].cx + rng.range(-330, 330), z = REGIONS[r].cz + rng.range(-330, 330);
        if (this.terrain.regionAt(x, z) !== r) continue;
        const h = this.h(x, z);
        if (h < 2 || Math.max(Math.abs(x), Math.abs(z)) > 900) continue;
        // prefer high or tricky spots: compare with neighbors
        const nb = (this.h(x + 15, z) + this.h(x - 15, z) + this.h(x, z + 15) + this.h(x, z - 15)) / 4;
        if (h - nb < 4 && rng.chance(0.85)) continue;
        if (this.shards.some((s) => Math.hypot(s.x - x, s.z - z) < 60)) continue;
        this.shards.push({ id: 'es' + id++, x, y: h + 1.4, z });
        made++;
      }
    }
  }
  update(dt: number, time: number, night: number, viewer?: THREE.Vector3) {
    if (viewer && (this.cullT -= dt) <= 0) {
      this.cullT = 0.4;
      const r = this.cullDistance + 115;
      for (const c of this.cells) c.g.visible = Math.hypot(c.x - viewer.x, c.z - viewer.z) < r;
    }
    this.windowMat.emissiveIntensity = 0.15 + night * 1.6;
    for (const m of this.portalMats) m.uniforms.uTime.value = time;
    for (const [, w] of this.waypointMeshes) { w.rings.rotation.y += dt * 0.8; w.rings.children[0].rotation.y += dt; }
    this.spireCrystals.forEach((c, i) => (c.rotation.y = time * 0.3 + i));
    this.spireBarrier.rotation.y += dt * 0.05;
  }
}
