import * as THREE from 'three';

export interface Circle { x: number; z: number; r: number; top: number; tag?: string }
export interface Box { minX: number; maxX: number; minZ: number; maxZ: number; bottom: number; top: number; tag?: string; walkable?: boolean }
const CELL = 32;
/** Spatial-hashed static colliders: circles (trees, rocks) and axis-aligned boxes (buildings, walls). */
export class Colliders {
  circles = new Map<string, Circle[]>();
  boxes: Box[] = [];
  boxGrid = new Map<string, Box[]>();
  private key(i: number, j: number) { return i + ',' + j; }
  clear() { this.circles.clear(); this.boxes = []; this.boxGrid.clear(); }
  addCircle(c: Circle) {
    const k = this.key(Math.floor(c.x / CELL), Math.floor(c.z / CELL));
    if (!this.circles.has(k)) this.circles.set(k, []);
    this.circles.get(k)!.push(c);
    return c;
  }
  removeCircles(list: Circle[]) {
    for (const c of list) {
      const k = this.key(Math.floor(c.x / CELL), Math.floor(c.z / CELL));
      const arr = this.circles.get(k); if (!arr) continue;
      const i = arr.indexOf(c); if (i >= 0) arr.splice(i, 1);
    }
  }
  addBox(b: Box) {
    this.boxes.push(b);
    for (let i = Math.floor(b.minX / CELL); i <= Math.floor(b.maxX / CELL); i++)
      for (let j = Math.floor(b.minZ / CELL); j <= Math.floor(b.maxZ / CELL); j++) {
        const k = this.key(i, j); if (!this.boxGrid.has(k)) this.boxGrid.set(k, []); this.boxGrid.get(k)!.push(b);
      }
    return b;
  }
  removeBox(b: Box) {
    const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1);
    this.boxGrid.forEach((arr) => { const j = arr.indexOf(b); if (j >= 0) arr.splice(j, 1); });
  }
  /** Push a cylinder (pos, radius) out of colliders. Returns true if collided. */
  resolve(pos: THREE.Vector3, radius: number, height = 1.8): boolean {
    let hit = false;
    const ci = Math.floor(pos.x / CELL), cj = Math.floor(pos.z / CELL);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const arr = this.circles.get(this.key(ci + di, cj + dj));
      if (arr) for (const c of arr) {
        if (pos.y > c.top) continue;
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const d2 = dx * dx + dz * dz, rr = c.r + radius;
        if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = c.x + dx / d * rr; pos.z = c.z + dz / d * rr; hit = true; }
      }
      const barr = this.boxGrid.get(this.key(ci + di, cj + dj));
      if (barr) for (const b of barr) if (this.pushBox(pos, radius, height, b)) hit = true;
    }
    return hit;
  }
  private pushBox(pos: THREE.Vector3, r: number, h: number, b: Box) {
    if (pos.y >= b.top - 0.05 || pos.y + h < b.bottom) return false;
    const cx = Math.max(b.minX, Math.min(pos.x, b.maxX)), cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    if (b.walkable && pos.y > b.top - 0.6) { pos.y = b.top; return false; }
    if (d2 > 1e-8) { const d = Math.sqrt(d2); pos.x = cx + dx / d * r; pos.z = cz + dz / d * r; }
    else {
      // inside: push along smallest axis
      const l = pos.x - b.minX, rr = b.maxX - pos.x, f = pos.z - b.minZ, k = b.maxZ - pos.z;
      const m = Math.min(l, rr, f, k);
      if (m === l) pos.x = b.minX - r; else if (m === rr) pos.x = b.maxX + r; else if (m === f) pos.z = b.minZ - r; else pos.z = b.maxZ + r;
    }
    return true;
  }
  /** Height of walkable box tops under a point (or -Infinity). */
  platformHeight(x: number, z: number, y: number) {
    let best = -Infinity;
    const arr = this.boxGrid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (arr) for (const b of arr) if (b.walkable && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.top <= y + 0.7 && b.top > best) best = b.top;
    return best;
  }
  /** Ray (horizontal-ish segment) vs boxes for camera collision. Returns fraction t in [0,1]. */
  raycast(from: THREE.Vector3, to: THREE.Vector3) {
    let tmin = 1;
    const dir = new THREE.Vector3().subVectors(to, from);
    for (const b of this.boxes) {
      let t0 = 0, t1 = 1;
      const axes: [number, number, number, number][] = [[from.x, dir.x, b.minX, b.maxX], [from.y, dir.y, b.bottom, b.top], [from.z, dir.z, b.minZ, b.maxZ]];
      let ok = true;
      for (const [o, d, mn, mx] of axes) {
        if (Math.abs(d) < 1e-8) { if (o < mn || o > mx) { ok = false; break; } continue; }
        let a = (mn - o) / d, c = (mx - o) / d; if (a > c) { const t = a; a = c; c = t; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < tmin && t0 > 0) tmin = t0;
    }
    return tmin;
  }
}
