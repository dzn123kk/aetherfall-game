import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Paint a geometry with a solid vertex color (optionally with vertical gradient). */
export function paint(g: THREE.BufferGeometry, color: number | THREE.Color, bottom?: number | THREE.Color, jitter = 0) {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color as any);
  const cb = bottom !== undefined ? new THREE.Color(bottom as any) : c;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - bb.min.y) / Math.max(0.0001, bb.max.y - bb.min.y);
    tmp.copy(cb).lerp(c, t);
    const j = jitter ? (Math.sin(i * 12.9898 + pos.getX(i) * 78.233) * 0.5) * jitter : 0;
    arr[i * 3] = tmp.r + j; arr[i * 3 + 1] = tmp.g + j; arr[i * 3 + 2] = tmp.b + j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  return geo;
}
export function merge(list: THREE.BufferGeometry[]) {
  const norm = list.map((g) => {
    let geo = g.index ? g.toNonIndexed() : g;
    if (geo.attributes.uv) geo.deleteAttribute('uv');
    if (!geo.attributes.color) geo = paint(geo, 0xffffff);
    return geo;
  });
  const m = mergeGeometries(norm, false)!;
  m.computeVertexNormals();
  return m;
}
export const T = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m);
  return g;
};
/** Deform vertices with noise for organic look. */
export function wobble(g: THREE.BufferGeometry, amt: number, seed = 1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 2) * Math.sin(y * 2.3 + seed * 3);
    p.setXYZ(i, x * (1 + n * amt), y * (1 + n * amt * 0.5), z * (1 + n * amt));
  }
  g.computeVertexNormals();
  return g;
}
/** Triangular prism roof along X axis. */
export function roofGeo(w: number, d: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  return g;
}
