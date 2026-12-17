import * as THREE from 'three';
import { Noise2D, smoothstep, clamp, lerp } from '../core/math';
import { REGIONS, STAMPS, WORLD_HALF, LOCAL_WATERS, SPIRE } from '../data/world';
import { detailTexture } from './Materials';

export const GRID_STEP = 2;
export const GRID_N = WORLD_HALF * 2 / GRID_STEP + 1; // 1025
export const CHUNK_SIZE = 128;
export const CHUNKS = (WORLD_HALF * 2) / CHUNK_SIZE; // 16

const REGION_COLORS = [
  { grass: [0.33, 0.6, 0.22], grass2: [0.52, 0.7, 0.26], rock: [0.48, 0.46, 0.42], sand: [0.82, 0.76, 0.55] },
  { grass: [0.9, 0.93, 0.98], grass2: [0.78, 0.84, 0.92], rock: [0.42, 0.45, 0.52], sand: [0.7, 0.72, 0.7] },
  { grass: [0.93, 0.76, 0.48], grass2: [0.88, 0.66, 0.4], rock: [0.66, 0.45, 0.3], sand: [0.9, 0.8, 0.55] },
  { grass: [0.27, 0.34, 0.2], grass2: [0.35, 0.3, 0.24], rock: [0.3, 0.3, 0.3], sand: [0.33, 0.3, 0.22] },
  { grass: [0.5, 0.68, 0.3], grass2: [0.78, 0.72, 0.38], rock: [0.82, 0.8, 0.74], sand: [0.85, 0.8, 0.62] },
];

export class Terrain {
  heights = new Float32Array(GRID_N * GRID_N);
  region = new Uint8Array(GRID_N * GRID_N);
  noise = new Noise2D(1337);
  noise2 = new Noise2D(4242);
  material: THREE.MeshStandardMaterial;
  ready = false;
  heightTex!: THREE.DataTexture;

  constructor() {
    const tex = detailTexture(256, 7);
    tex.repeat.set(1, 1);
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.92, metalness: 0 });
    this.material.onBeforeCompile = (sh) => {
      // second detail scale to break tiling
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
        vec4 t1 = texture2D(map, vMapUv);
        vec4 t2 = texture2D(map, vMapUv * 0.137 + 0.31);
        diffuseColor.rgb *= mix(0.9, 1.08, t1.r) * mix(0.93, 1.06, t2.r) * 1.04;`);
    };
  }

  private regionWeights(x: number, z: number, out: Float32Array) {
    const wx = x + this.noise.noise(x * 0.004, z * 0.004) * 90;
    const wz = z + this.noise.noise(x * 0.004 + 50, z * 0.004 + 50) * 90;
    let dmin = 1e9;
    const d = [0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) {
      const r = REGIONS[i];
      let di = Math.hypot(wx - r.cx, wz - r.cz);
      if (i === 0) di *= 1.0; else di += 0;
      d[i] = di; if (di < dmin) dmin = di;
    }
    let sum = 0;
    for (let i = 0; i < 5; i++) { const w = Math.exp(-(d[i] - dmin) / 28); out[i] = w; sum += w; }
    for (let i = 0; i < 5; i++) out[i] /= sum;
  }

  private regionHeight(i: number, x: number, z: number) {
    const n = this.noise, n2 = this.noise2;
    switch (i) {
      case 0: {
        let h = 5 + n.fbm(x * 0.0035, z * 0.0035, 5) * 16 + Math.max(0, n2.ridged(x * 0.005, z * 0.005, 4) - 0.45) * 40;
        h += n.noise(x * 0.02, z * 0.02) * 1.2;
        const lake = n2.fbm(x * 0.006 + 9, z * 0.006 - 3, 3);
        if (lake < -0.32) h -= (-0.32 - lake) * 60;
        return h;
      }
      case 1: {
        const r = n.ridged(x * 0.0028, z * 0.0028, 6);
        let h = 22 + r * r * 170 + n2.fbm(x * 0.008, z * 0.008, 4) * 12;
        const valley = Math.abs(n2.noise(x * 0.0022, z * 0.0022));
        h = lerp(18 + n.fbm(x * 0.01, z * 0.01, 3) * 6, h, smoothstep(0.03, 0.22, valley));
        return h;
      }
      case 2: {
        const w = n.noise(x * 0.002, z * 0.002) * 3;
        const dune = Math.pow(1 - Math.abs(n2.noise(x * 0.005 + w, z * 0.011)), 2) * 15;
        let h = 7 + dune + n.fbm(x * 0.004, z * 0.004, 4) * 10;
        const mesa = n2.fbm(x * 0.003 + 20, z * 0.003, 3);
        if (mesa > 0.35) h += smoothstep(0.35, 0.42, mesa) * 35;
        return h;
      }
      case 3: {
        return 1.1 + n.fbm(x * 0.012, z * 0.012, 4) * 3.2 + n2.fbm(x * 0.003, z * 0.003, 3) * 4;
      }
      default: {
        let h = 30 + n.fbm(x * 0.003, z * 0.003, 5) * 60 + n2.noise(x * 0.01, z * 0.01) * 4;
        const t = h / 18;
        const f = t - Math.floor(t);
        h = (Math.floor(t) + smoothstep(0.72, 1, f)) * 18 + f * 3;
        return h;
      }
    }
  }

  baseHeight(x: number, z: number, w = new Float32Array(5)) {
    this.regionWeights(x, z, w);
    let h = 0;
    for (let i = 0; i < 5; i++) if (w[i] > 0.01) h += w[i] * this.regionHeight(i, x, z);
    // central lake and spire island
    const r0 = Math.hypot(x - SPIRE.x, z - SPIRE.z);
    h = lerp(-12, h, smoothstep(85, 170, r0));
    if (r0 < 48) h = lerp(7, h < -12 ? -12 : h, smoothstep(32, 48, r0));
    // world border mountains
    const e = Math.max(Math.abs(x), Math.abs(z));
    h += smoothstep(880, 1010, e) * 170 * (0.7 + 0.3 * this.noise.noise(x * 0.01, z * 0.01));
    return h;
  }

  async generate(onProgress: (p: number) => void) {
    const N = GRID_N;
    const w = new Float32Array(5);
    const t0 = performance.now();
    let last = t0;
    for (let j = 0; j < N; j++) {
      const z = -WORLD_HALF + j * GRID_STEP;
      for (let i = 0; i < N; i++) {
        const x = -WORLD_HALF + i * GRID_STEP;
        const h = this.baseHeight(x, z, w);
        const idx = j * N + i;
        this.heights[idx] = h;
        let best = 0; for (let k = 1; k < 5; k++) if (w[k] > w[best]) best = k;
        this.region[idx] = best;
      }
      if (performance.now() - last > 30) { onProgress(j / N * 0.9); await new Promise((r) => setTimeout(r, 0)); last = performance.now(); }
    }
    this.applyStamps();
    onProgress(0.95);
    this.buildHeightTexture();
    this.ready = true;
  }

  private applyStamps() {
    const N = GRID_N;
    for (const s of STAMPS) {
      const ci = Math.round((s.x + WORLD_HALF) / GRID_STEP), cj = Math.round((s.z + WORLD_HALF) / GRID_STEP);
      const centerH = this.heights[clamp(cj, 0, N - 1) * N + clamp(ci, 0, N - 1)];
      const rr = Math.ceil((s.r + 12) / GRID_STEP);
      let target = s.h ?? Math.max(3, centerH);
      if (s.type === 'flatten') {
        // average height in radius for natural result
        let sum = 0, cnt = 0;
        for (let dj = -rr; dj <= rr; dj += 3) for (let di = -rr; di <= rr; di += 3) {
          const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
          sum += this.heights[jj * N + ii]; cnt++;
        }
        target = Math.max(3, sum / Math.max(1, cnt));
        if (s.h !== undefined) target = s.h;
      }
      for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
        const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const x = -WORLD_HALF + ii * GRID_STEP, z = -WORLD_HALF + jj * GRID_STEP;
        const d = Math.hypot(x - s.x, z - s.z);
        const idx = jj * N + ii;
        const h = this.heights[idx];
        if (s.type === 'flatten') {
          const k = 1 - smoothstep(s.r, s.r + 12, d);
          this.heights[idx] = lerp(h, target, k);
        } else if (s.type === 'plateau') {
          const k = 1 - smoothstep(s.r - 3, s.r + 1, d);
          let nh = Math.max(h, lerp(h, target, k));
          if (s.r2 && d < s.r2 + 2) nh = lerp(nh, target - 5, 1 - smoothstep(s.r2 - 4, s.r2 + 2, d));
          this.heights[idx] = nh;
        } else if (s.type === 'pool') {
          const k = 1 - smoothstep(s.r * 0.6, s.r, d);
          this.heights[idx] = Math.min(h, lerp(h, target, k));
        }
      }
    }
  }

  private buildHeightTexture() {
    // low-res height texture for water depth shading (256x256)
    const R = 512;
    const data = new Float32Array(R * R);
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      const x = -WORLD_HALF + (i + 0.5) / R * WORLD_HALF * 2, z = -WORLD_HALF + (j + 0.5) / R * WORLD_HALF * 2;
      data[j * R + i] = this.getHeight(x, z);
    }
    this.heightTex = new THREE.DataTexture(data, R, R, THREE.RedFormat, THREE.FloatType);
    this.heightTex.magFilter = THREE.LinearFilter; this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.needsUpdate = true;
  }

  getHeight(x: number, z: number) {
    const fx = clamp((x + WORLD_HALF) / GRID_STEP, 0, GRID_N - 1.001);
    const fz = clamp((z + WORLD_HALF) / GRID_STEP, 0, GRID_N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const N = GRID_N, H = this.heights;
    const a = H[j * N + i], b = H[j * N + i + 1], c = H[(j + 1) * N + i], d = H[(j + 1) * N + i + 1];
    // match triangle split used in mesh (diagonal from a to d)
    if (tx > tz) return a + (b - a) * tx + (d - b) * tz;
    return a + (d - c) * tx + (c - a) * tz;
  }
  getNormal(x: number, z: number, out = new THREE.Vector3()) {
    const e = 1.5;
    const hl = this.getHeight(x - e, z), hr = this.getHeight(x + e, z);
    const hd = this.getHeight(x, z - e), hu = this.getHeight(x, z + e);
    return out.set(hl - hr, 2 * e, hd - hu).normalize();
  }
  slopeAt(x: number, z: number) { return 1 - this.getNormal(x, z).y; }
  regionAt(x: number, z: number) {
    const i = Math.round(clamp((x + WORLD_HALF) / GRID_STEP, 0, GRID_N - 1));
    const j = Math.round(clamp((z + WORLD_HALF) / GRID_STEP, 0, GRID_N - 1));
    return this.region[j * GRID_N + i];
  }
  waterLevelAt(x: number, z: number) {
    for (const w of LOCAL_WATERS) if ((x - w.x) ** 2 + (z - w.z) ** 2 < w.r * w.r) return w.level;
    return 0;
  }

  colorAt(x: number, z: number, h: number, ny: number, out: number[]) {
    const reg = this.regionAt(x, z);
    const pal = REGION_COLORS[reg];
    const n = this.noise2.noise(x * 0.03, z * 0.03) * 0.5 + 0.5;
    const n2 = this.noise.noise(x * 0.15, z * 0.15) * 0.06;
    let r = lerp(pal.grass[0], pal.grass2[0], n), g = lerp(pal.grass[1], pal.grass2[1], n), b = lerp(pal.grass[2], pal.grass2[2], n);
    const wl = this.waterLevelAt(x, z);
    if (h < wl + 1.6) { const k = smoothstep(wl + 1.6, wl + 0.2, h); r = lerp(r, pal.sand[0], k); g = lerp(g, pal.sand[1], k); b = lerp(b, pal.sand[2], k); }
    if (reg === 1 && h < 30) { const k = smoothstep(30, 18, h) * 0.6; r = lerp(r, 0.55, k); g = lerp(g, 0.62, k); b = lerp(b, 0.55, k); }
    if (reg === 0 && h > 45) { const k = smoothstep(45, 60, h); r = lerp(r, 0.55, k); g = lerp(g, 0.55, k); b = lerp(b, 0.5, k); }
    const rockK = smoothstep(0.82, 0.68, ny);
    r = lerp(r, pal.rock[0], rockK); g = lerp(g, pal.rock[1], rockK); b = lerp(b, pal.rock[2], rockK);
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > 900 && h > 60) { const k = smoothstep(60, 110, h); r = lerp(r, 0.95, k); g = lerp(g, 0.96, k); b = lerp(b, 1, k); }
    out[0] = r + n2; out[1] = g + n2; out[2] = b + n2;
  }

  /** Build chunk geometry at given resolution, with skirts to hide LOD seams. */
  buildChunkGeometry(cx: number, cz: number, segs: number) {
    const x0 = -WORLD_HALF + cx * CHUNK_SIZE, z0 = -WORLD_HALF + cz * CHUNK_SIZE;
    const v = segs + 1;
    const step = CHUNK_SIZE / segs;
    const vertCount = v * v + 4 * v;
    const pos = new Float32Array(vertCount * 3);
    const col = new Float32Array(vertCount * 3);
    const nor = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const tmpN = new THREE.Vector3();
    const c = [0, 0, 0];
    let p = 0;
    const put = (x: number, z: number, y: number, skirt: boolean) => {
      this.getNormal(x, z, tmpN);
      this.colorAt(x, z, y, tmpN.y, c);
      pos[p * 3] = x; pos[p * 3 + 1] = skirt ? y - 6 : y; pos[p * 3 + 2] = z;
      nor[p * 3] = tmpN.x; nor[p * 3 + 1] = tmpN.y; nor[p * 3 + 2] = tmpN.z;
      col[p * 3] = c[0]; col[p * 3 + 1] = c[1]; col[p * 3 + 2] = c[2];
      uv[p * 2] = x / 14; uv[p * 2 + 1] = z / 14;
      p++;
    };
    for (let j = 0; j < v; j++) for (let i = 0; i < v; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      put(x, z, this.getHeight(x, z), false);
    }
    const idx: number[] = [];
    for (let j = 0; j < segs; j++) for (let i = 0; i < segs; i++) {
      const a = j * v + i, b = a + 1, cc = a + v, d = cc + 1;
      idx.push(a, cc, d, a, d, b);
    }
    // skirts: 4 edges
    const edges: number[][] = [[], [], [], []];
    for (let i = 0; i < v; i++) { edges[0].push(i); edges[1].push((v - 1) * v + i); edges[2].push(i * v); edges[3].push(i * v + v - 1); }
    for (let e = 0; e < 4; e++) {
      const start = p;
      for (const vi of edges[e]) put(pos[vi * 3], pos[vi * 3 + 2], pos[vi * 3 + 1], true);
      for (let k = 0; k < v - 1; k++) {
        const a = edges[e][k], b = edges[e][k + 1], sa = start + k, sb = start + k + 1;
        idx.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa); // double-sided skirt
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }

  /** Render a top-down map image (used by minimap and world map). */
  renderMapCanvas(size = 1024) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const c = [0, 0, 0];
    const nrm = new THREE.Vector3();
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = -WORLD_HALF + (i + 0.5) / size * WORLD_HALF * 2, z = -WORLD_HALF + (j + 0.5) / size * WORLD_HALF * 2;
      const h = this.getHeight(x, z);
      this.getNormal(x, z, nrm);
      const wl = this.waterLevelAt(x, z);
      let r, g, b;
      if (h < wl) { const d = clamp((wl - h) / 12, 0, 1); r = lerp(0.35, 0.1, d); g = lerp(0.65, 0.35, d); b = lerp(0.8, 0.6, d); }
      else {
        this.colorAt(x, z, h, nrm.y, c);
        const shade = clamp(0.75 + (nrm.x * -0.6 + nrm.z * -0.4) * 1.2, 0.45, 1.25);
        r = c[0] * shade; g = c[1] * shade; b = c[2] * shade;
        const contour = Math.abs((h / 15) % 1) < 0.06 && h > 2 ? 0.88 : 1; r *= contour; g *= contour; b *= contour;
      }
      const k = (j * size + i) * 4;
      img.data[k] = clamp(r * 255, 0, 255); img.data[k + 1] = clamp(g * 255, 0, 255); img.data[k + 2] = clamp(b * 255, 0, 255); img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}
