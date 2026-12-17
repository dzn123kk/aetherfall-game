import * as THREE from 'three';
import { Terrain, CHUNK_SIZE, CHUNKS } from './Terrain';
import { SPECIES, REGION_FLORA, REGION_DENSITY, GRASS_COLORS, GRASS_DENSITY, grassGeo, flowerGeo, buildSpecies } from './Vegetation';
import { toon } from './Materials';
import { RNG } from '../core/math';
import { Colliders, Circle } from '../core/Physics';
import { settings } from '../core/Settings';
import { WORLD_HALF, SETTLEMENTS, DUNGEON_ENTRANCES, WAYPOINTS, STAMPS } from '../data/world';

interface Chunk {
  cx: number; cz: number; lod: number; terrain?: THREE.Mesh; veg?: THREE.Group; vegLod: number;
  grass?: THREE.Group; colliders: Circle[]; vegData?: Map<string, THREE.Matrix4[]>;
}

/** Streams terrain chunks + instanced vegetation around the player with LOD. */
export class World {
  chunks = new Map<string, Chunk>();
  group = new THREE.Group();
  queue: Chunk[] = [];
  timer = 0;
  grassGeos: THREE.BufferGeometry[] = [];
  flowerGeos: THREE.BufferGeometry[] = [];
  grassMat = toon(0xffffff, { vertexColors: true, wind: true, rim: 0.1 });
  exclusion: { x: number; z: number; r: number }[] = [];
  constructor(public terrain: Terrain, public scene: THREE.Scene, public colliders: Colliders) {
    buildSpecies();
    this.grassGeos = GRASS_COLORS.map(([a, b]) => grassGeo(a, b));
    this.flowerGeos = [0xff7aa8, 0xffe060, 0xa0b0ff, 0xffffff].map((c) => flowerGeo(c));
    scene.add(this.group);
    for (const s of SETTLEMENTS) this.exclusion.push({ x: s.x, z: s.z, r: s.r + 8 });
    for (const d of DUNGEON_ENTRANCES) this.exclusion.push({ x: d.x, z: d.z, r: d.id === 'spire' ? 60 : 24 });
    for (const w of WAYPOINTS) this.exclusion.push({ x: w.x, z: w.z, r: 9 });
    for (const s of STAMPS) if (s.type === 'flatten' && s.r > 60) this.exclusion.push({ x: s.x, z: s.z, r: s.r });
  }
  excluded(x: number, z: number, pad = 0) {
    for (const e of this.exclusion) if ((x - e.x) ** 2 + (z - e.z) ** 2 < (e.r + pad) ** 2) return true;
    return false;
  }
  private key(cx: number, cz: number) { return cx + ',' + cz; }

  update(dt: number, pos: THREE.Vector3, force = false) {
    this.timer -= dt;
    if (this.timer <= 0 || force) {
      this.timer = 0.3;
      const pcx = Math.floor((pos.x + WORLD_HALF) / CHUNK_SIZE), pcz = Math.floor((pos.z + WORLD_HALF) / CHUNK_SIZE);
      const R = settings.viewDistance;
      const want = new Set<string>();
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const cx = pcx + dx, cz = pcz + dz;
        if (cx < 0 || cz < 0 || cx >= CHUNKS || cz >= CHUNKS) continue;
        if (dx * dx + dz * dz > (R + 0.5) ** 2) continue;
        // distance from player to chunk center (in chunks)
        const ccx = -WORLD_HALF + (cx + 0.5) * CHUNK_SIZE, ccz = -WORLD_HALF + (cz + 0.5) * CHUNK_SIZE;
        const d = Math.hypot(ccx - pos.x, ccz - pos.z) / CHUNK_SIZE;
        const lod = d < 1.3 ? 0 : d < 2.6 ? 1 : 2;
        const k = this.key(cx, cz);
        want.add(k);
        let ch = this.chunks.get(k);
        if (!ch) { ch = { cx, cz, lod: -1, vegLod: -1, colliders: [] }; this.chunks.set(k, ch); }
        (ch as any).wantLod = lod;
        (ch as any).dist = d;
        if (ch.lod !== lod && !this.queue.includes(ch)) this.queue.push(ch);
        // grass
        const wantGrass = d < 1.25 && settings.grassDensity > 0.05;
        if (wantGrass && !ch.grass) this.buildGrass(ch);
        if (!wantGrass && ch.grass) this.disposeGrass(ch);
        if (ch.veg) ch.veg.children.forEach((m) => { (m as THREE.Mesh).castShadow = d < 1.6 && (m.userData.shadow as boolean); });
      }
      for (const [k, ch] of this.chunks) if (!want.has(k)) this.unload(ch, k);
      this.queue.sort((a: any, b: any) => a.dist - b.dist);
    }
    let budget = force ? 999 : 2;
    while (budget-- > 0 && this.queue.length) {
      const ch = this.queue.shift()!;
      if (!this.chunks.has(this.key(ch.cx, ch.cz))) continue;
      this.buildChunk(ch, (ch as any).wantLod);
    }
  }
  loadingPending() { return this.queue.length; }

  private buildChunk(ch: Chunk, lod: number) {
    const segs = [64, 32, 12][lod];
    const geo = this.terrain.buildChunkGeometry(ch.cx, ch.cz, segs);
    if (ch.terrain) { ch.terrain.geometry.dispose(); ch.terrain.geometry = geo; }
    else {
      ch.terrain = new THREE.Mesh(geo, this.terrain.material);
      ch.terrain.receiveShadow = true;
      this.group.add(ch.terrain);
    }
    ch.lod = lod;
    const vLod = lod === 0 ? 0 : 1;
    if (ch.vegLod !== vLod) this.buildVeg(ch, vLod);
  }

  private genVegData(ch: Chunk) {
    const data = new Map<string, THREE.Matrix4[]>();
    const rng = new RNG(ch.cx * 7919 + ch.cz * 104729 + 17);
    const x0 = -WORLD_HALF + ch.cx * CHUNK_SIZE, z0 = -WORLD_HALF + ch.cz * CHUNK_SIZE;
    const t = this.terrain;
    const tries = 90;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < tries; i++) {
      const x = x0 + rng.next() * CHUNK_SIZE, z = z0 + rng.next() * CHUNK_SIZE;
      const reg = t.regionAt(x, z);
      const forest = t.noise2.noise(x * 0.008, z * 0.008) * 0.5 + 0.5;
      if (rng.next() > REGION_DENSITY[reg] * (0.25 + forest * 0.95)) continue;
      const h = t.getHeight(x, z);
      const wl = t.waterLevelAt(x, z);
      if (h < wl + 0.4) continue;
      if (Math.max(Math.abs(x), Math.abs(z)) > 960) continue;
      if (this.excluded(x, z, 4)) continue;
      const slope = t.slopeAt(x, z);
      if (slope > 0.32) continue;
      // pick species
      const table = REGION_FLORA[reg];
      let tot = 0; for (const [, w] of table) tot += w;
      let r = rng.next() * tot, key = table[0][0];
      for (const [k, w] of table) { r -= w; if (r <= 0) { key = k; break; } }
      if (key === 'palm' && h > wl + 6) key = 'cactus';
      if (reg === 1 && h < 26 && key === 'snowpine') key = 'pine';
      const sp = SPECIES[key];
      const sc = 0.75 + rng.next() * 0.6;
      p.set(x, h - 0.15, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.next() * Math.PI * 2);
      s.set(sc, sc * (0.85 + rng.next() * 0.3), sc);
      m.compose(p, q, s);
      if (!data.has(key)) data.set(key, []);
      data.get(key)!.push(m.clone());
      if (sp.radius > 0) ch.colliders.push(this.colliders.addCircle({ x, z, r: sp.radius * sc, top: h + 6 * sc }));
    }
    ch.vegData = data;
  }

  private buildVeg(ch: Chunk, lod: number) {
    if (!ch.vegData) this.genVegData(ch);
    if (ch.veg) { ch.veg.children.forEach((c) => (c as THREE.InstancedMesh).dispose()); this.group.remove(ch.veg); }
    const g = new THREE.Group();
    for (const [key, mats] of ch.vegData!) {
      const sp = SPECIES[key];
      const mat = sp.emissive ? toon(0xffffff, { vertexColors: true, emissive: sp.emissive, emissiveIntensity: 1.2, rim: 0.5 }) : toon(0xffffff, { vertexColors: true, wind: sp.wind, rim: 0.25 });
      const im = new THREE.InstancedMesh(lod === 0 ? sp.hi : sp.lo, mat, mats.length);
      mats.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.userData.shadow = sp.shadow;
      im.receiveShadow = lod === 0;
      g.add(im);
    }
    ch.veg = g; ch.vegLod = lod;
    this.group.add(g);
  }

  private buildGrass(ch: Chunk) {
    const t = this.terrain;
    const rng = new RNG(ch.cx * 31 + ch.cz * 977 + 5);
    const x0 = -WORLD_HALF + ch.cx * CHUNK_SIZE, z0 = -WORLD_HALF + ch.cz * CHUNK_SIZE;
    const perReg = new Map<number, THREE.Matrix4[]>();
    const flowers: THREE.Matrix4[][] = [[], [], [], []];
    const n = Math.floor(2600 * settings.grassDensity);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const x = x0 + rng.next() * CHUNK_SIZE, z = z0 + rng.next() * CHUNK_SIZE;
      const reg = t.regionAt(x, z);
      if (rng.next() > GRASS_DENSITY[reg]) continue;
      const h = t.getHeight(x, z);
      if (h < t.waterLevelAt(x, z) + 0.2) continue;
      const nrm = t.getNormal(x, z);
      if (nrm.y < 0.82) continue;
      if (reg === 1 && h > 40) continue;
      const patch = t.noise.noise(x * 0.05, z * 0.05);
      if (patch < -0.35) continue;
      const sc = 0.8 + rng.next() * 0.9;
      p.set(x, h - 0.05, z);
      q.setFromAxisAngle(up, rng.next() * 6.28);
      s.set(sc, sc * (0.8 + patch * 0.4 + 0.3), sc);
      m.compose(p, q, s);
      if (reg === 0 || reg === 4) { if (rng.next() < 0.04) { flowers[Math.floor(rng.next() * 4)].push(m.clone()); continue; } }
      if (!perReg.has(reg)) perReg.set(reg, []);
      perReg.get(reg)!.push(m.clone());
    }
    const g = new THREE.Group();
    for (const [reg, mats] of perReg) {
      const im = new THREE.InstancedMesh(this.grassGeos[reg], this.grassMat, mats.length);
      mats.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.computeBoundingSphere(); im.receiveShadow = true;
      g.add(im);
    }
    flowers.forEach((mats, i) => {
      if (!mats.length) return;
      const im = new THREE.InstancedMesh(this.flowerGeos[i], this.grassMat, mats.length);
      mats.forEach((mm, k) => im.setMatrixAt(k, mm));
      im.computeBoundingSphere();
      g.add(im);
    });
    ch.grass = g;
    this.group.add(g);
  }
  private disposeGrass(ch: Chunk) {
    if (!ch.grass) return;
    ch.grass.children.forEach((c) => (c as THREE.InstancedMesh).dispose());
    this.group.remove(ch.grass); ch.grass = undefined;
  }
  private unload(ch: Chunk, k: string) {
    if (ch.terrain) { ch.terrain.geometry.dispose(); this.group.remove(ch.terrain); }
    if (ch.veg) { ch.veg.children.forEach((c) => (c as THREE.InstancedMesh).dispose()); this.group.remove(ch.veg); }
    this.disposeGrass(ch);
    this.colliders.removeCircles(ch.colliders);
    const qi = this.queue.indexOf(ch); if (qi >= 0) this.queue.splice(qi, 1);
    this.chunks.delete(k);
  }
  unloadAll() { for (const [k, ch] of [...this.chunks]) this.unload(ch, k); }
  setVisible(v: boolean) { this.group.visible = v; }
}
