import * as THREE from 'three';
import { glow } from '../world/Materials';

const slashVert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;
const slashFrag = `uniform vec3 uColor; uniform float uLife; uniform float uProg; varying vec2 vUv;
void main(){
  float along = vUv.x; float across = vUv.y;
  float head = smoothstep(uProg - 0.9, uProg, along) * step(along, uProg + 0.02);
  float edge = pow(across, 3.0);
  float core = smoothstep(0.82, 1.0, across);
  float a = head * (edge * 0.9 + core * 1.5) * uLife;
  vec3 c = mix(uColor, vec3(1.0), core * 0.8);
  gl_FragColor = vec4(c * (1.0 + core * 2.0), a);
}`;
const trailFrag = `uniform vec3 uColor; varying vec2 vUv;
void main(){ float a = vUv.x * vUv.x * smoothstep(0.0, 0.6, vUv.y); vec3 c = mix(uColor, vec3(1.0), pow(vUv.y,4.0)*vUv.x); gl_FragColor = vec4(c*1.6, a*0.85); }`;

interface Particle { pos: THREE.Vector3; vel: THREE.Vector3; life: number; max: number; size: number; color: THREE.Color; grav: number; drag: number }
interface Timed { obj: THREE.Object3D; t: number; max: number; update: (k: number, o: THREE.Object3D, dt: number) => void }

/** Weapon trail ribbon following blade base and tip. */
export class Trail {
  mesh: THREE.Mesh;
  n = 14;
  base: THREE.Vector3[] = []; tip: THREE.Vector3[] = [];
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  active = false; fade = 0;
  constructor(scene: THREE.Scene, color: number) {
    this.geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.n * 2 * 3), uv = new Float32Array(this.n * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < this.n; i++) {
      uv[i * 4] = i / (this.n - 1); uv[i * 4 + 1] = 0; uv[i * 4 + 2] = i / (this.n - 1); uv[i * 4 + 3] = 1;
      if (i < this.n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      this.base.push(new THREE.Vector3()); this.tip.push(new THREE.Vector3());
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ vertexShader: slashVert, fragmentShader: trailFrag, uniforms: { uColor: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  setColor(c: number) { this.mat.uniforms.uColor.value.setHex(c); }
  reset(b: THREE.Vector3, t: THREE.Vector3) { for (let i = 0; i < this.n; i++) { this.base[i].copy(b); this.tip[i].copy(t); } }
  push(b: THREE.Vector3, t: THREE.Vector3) {
    if (!this.mesh.visible) this.reset(b, t);
    this.base.shift(); this.tip.shift();
    this.base.push(b.clone()); this.tip.push(t.clone());
    const p = this.geo.attributes.position.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      p[i * 6] = this.base[i].x; p[i * 6 + 1] = this.base[i].y; p[i * 6 + 2] = this.base[i].z;
      p[i * 6 + 3] = this.tip[i].x; p[i * 6 + 4] = this.tip[i].y; p[i * 6 + 5] = this.tip[i].z;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  update(active: boolean, b: THREE.Vector3, t: THREE.Vector3) {
    if (active) { this.fade = 1; this.mesh.visible = true; this.push(b, t); }
    else if (this.mesh.visible) {
      this.fade -= 0.12;
      this.push(this.base[this.n - 1], this.tip[this.n - 1]);
      if (this.fade <= 0) this.mesh.visible = false;
    }
  }
  dispose(scene: THREE.Scene) { scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

export class VFX {
  particles: Particle[] = [];
  maxP = 1500;
  points: THREE.Points;
  pGeo: THREE.BufferGeometry;
  timed: Timed[] = [];
  ringGeo = new THREE.RingGeometry(0.8, 1, 48);
  sphereGeo = new THREE.SphereGeometry(1, 16, 12);
  constructor(public scene: THREE.Scene) {
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxP * 3), 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.maxP * 3), 3));
    this.pGeo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(this.maxP), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { uScale: { value: 400 } },
      vertexShader: `attribute float size; varying vec3 vColor; uniform float uScale; void main(){ vColor=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*uScale/max(1.0,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vColor; void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c); float a=smoothstep(0.5,0.0,d); gl_FragColor=vec4(vColor*(1.0+smoothstep(0.25,0.0,d)*1.5), a); }`,
    });
    this.points = new THREE.Points(this.pGeo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  setScale(h: number) { ((this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.45); }

  emit(pos: THREE.Vector3, count: number, color: number | THREE.Color, o: { speed?: number; up?: number; life?: number; size?: number; grav?: number; drag?: number; spread?: THREE.Vector3; dir?: THREE.Vector3 } = {}) {
    const c = new THREE.Color(color as any);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxP) this.particles.shift();
      const sp = (o.speed ?? 6) * (0.4 + Math.random() * 0.8);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(sp);
      if (o.dir) v.addScaledVector(o.dir, sp);
      v.y += o.up ?? 2;
      const p = pos.clone();
      if (o.spread) p.add(new THREE.Vector3((Math.random() - 0.5) * o.spread.x, (Math.random() - 0.5) * o.spread.y, (Math.random() - 0.5) * o.spread.z));
      const life = (o.life ?? 0.6) * (0.6 + Math.random() * 0.8);
      this.particles.push({ pos: p, vel: v, life, max: life, size: (o.size ?? 0.25) * (0.6 + Math.random() * 0.8), color: c.clone(), grav: o.grav ?? 9, drag: o.drag ?? 2 });
    }
  }
  /** Luminous slash arc in a plane. center=origin, basis f (forward) & r (rotated right), angles a0->a1, radii. */
  slash(center: THREE.Vector3, f: THREE.Vector3, r: THREE.Vector3, a0: number, a1: number, rIn: number, rOut: number, color: number, dur = 0.28) {
    const seg = 28;
    const pos = new Float32Array((seg + 1) * 2 * 3), uv = new Float32Array((seg + 1) * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, a = a0 + (a1 - a0) * t;
      const d = new THREE.Vector3().copy(f).multiplyScalar(Math.cos(a)).addScaledVector(r, Math.sin(a));
      const w = 0.6 + 0.4 * Math.sin(t * Math.PI);
      const pi = d.clone().multiplyScalar(rOut - (rOut - rIn) * w).add(center), po = d.clone().multiplyScalar(rOut).add(center);
      pos.set([pi.x, pi.y, pi.z, po.x, po.y, po.z], i * 6);
      uv.set([t, 0, t, 1], i * 4);
      if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ vertexShader: slashVert, fragmentShader: slashFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color(color) }, uLife: { value: 1 }, uProg: { value: 0 } } });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.timed.push({ obj: mesh, t: 0, max: dur, update: (k) => { m.uniforms.uProg.value = Math.min(1.6, k * 3.2); m.uniforms.uLife.value = 1 - Math.max(0, k - 0.4) / 0.6; } });
  }
  shockwave(pos: THREE.Vector3, radius: number, color: number, dur = 0.45, vertical = false) {
    const m = new THREE.Mesh(this.ringGeo, (glow(color, 1) as THREE.MeshBasicMaterial).clone());
    (m.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    m.position.copy(pos);
    if (!vertical) m.rotation.x = -Math.PI / 2;
    this.scene.add(m);
    this.timed.push({ obj: m, t: 0, max: dur, update: (k, o) => { const s = 0.2 + radius * (1 - Math.pow(1 - k, 3)); o.scale.setScalar(s); ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9; } });
  }
  flash(pos: THREE.Vector3, size: number, color: number, dur = 0.15) {
    const m = new THREE.Mesh(this.sphereGeo, (glow(color, 1) as THREE.MeshBasicMaterial).clone());
    m.position.copy(pos);
    this.scene.add(m);
    this.timed.push({ obj: m, t: 0, max: dur, update: (k, o) => { o.scale.setScalar(size * (0.4 + k)); ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k; } });
  }
  /** Spark burst + flash for weapon impacts. */
  hit(pos: THREE.Vector3, color: number, strength = 1, dir?: THREE.Vector3) {
    this.emit(pos, Math.round(14 * strength), color, { speed: 7 * strength, up: 1.5, life: 0.35, size: 0.22, grav: 6, dir: dir?.clone().multiplyScalar(0.5) });
    this.emit(pos, Math.round(6 * strength), 0xffffff, { speed: 10 * strength, up: 1, life: 0.18, size: 0.12, grav: 0 });
    this.flash(pos, 0.5 * strength, color, 0.12);
    // cross slash mark
    const f = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    this.slash(pos.clone().addScaledVector(f, -0.6 * strength), f, r, -0.5, 0.5, 0.2, 0.9 * strength, color, 0.16);
  }
  pillar(pos: THREE.Vector3, h: number, r: number, color: number, dur = 0.6) {
    const g = new THREE.CylinderGeometry(r, r, h, 20, 1, true);
    const m = new THREE.Mesh(g, (glow(color, 0.8) as THREE.MeshBasicMaterial).clone());
    (m.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    m.position.copy(pos).add(new THREE.Vector3(0, h / 2, 0));
    this.scene.add(m);
    this.timed.push({ obj: m, t: 0, max: dur, update: (k, o) => { o.scale.set(1 - k * 0.7, 1, 1 - k * 0.7); ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8; } });
    this.timed[this.timed.length - 1].obj.userData.dispose = g;
  }
  bolt(a: THREE.Vector3, b: THREE.Vector3, color: number) {
    const pts: THREE.Vector3[] = [];
    const n = 8;
    for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8)); pts.push(p); }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.scene.add(l);
    this.timed.push({ obj: l, t: 0, max: 0.2, update: (k, o) => { ((o as THREE.Line).material as THREE.LineBasicMaterial).opacity = 1 - k; } });
    this.emit(b, 8, color, { speed: 5, life: 0.3 });
  }
  /** Generic temporary object with custom updater. */
  addTimed(obj: THREE.Object3D, dur: number, update: Timed['update']) { this.scene.add(obj); this.timed.push({ obj, t: 0, max: dur, update }); }

  update(dt: number) {
    // timed
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      t.t += dt;
      const k = Math.min(1, t.t / t.max);
      t.update(k, t.obj, dt);
      if (k >= 1) {
        this.scene.remove(t.obj);
        const m = t.obj as THREE.Mesh;
        if (m.geometry && m.geometry !== this.ringGeo && m.geometry !== this.sphereGeo) m.geometry.dispose();
        if (m.material) (m.material as THREE.Material).dispose();
        this.timed.splice(i, 1);
      }
    }
    // particles
    const pos = this.pGeo.attributes.position.array as Float32Array;
    const col = this.pGeo.attributes.color.array as Float32Array;
    const size = this.pGeo.attributes.size.array as Float32Array;
    let n = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles[i] = this.particles[this.particles.length - 1]; this.particles.pop(); continue; }
      p.vel.y -= p.grav * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
    }
    for (const p of this.particles) {
      if (n >= this.maxP) break;
      const k = p.life / p.max;
      pos[n * 3] = p.pos.x; pos[n * 3 + 1] = p.pos.y; pos[n * 3 + 2] = p.pos.z;
      col[n * 3] = p.color.r * k; col[n * 3 + 1] = p.color.g * k; col[n * 3 + 2] = p.color.b * k;
      size[n] = p.size * (0.5 + k * 0.5);
      n++;
    }
    this.pGeo.setDrawRange(0, n);
    this.pGeo.attributes.position.needsUpdate = true; this.pGeo.attributes.color.needsUpdate = true; this.pGeo.attributes.size.needsUpdate = true;
  }
  clear() {
    for (const t of this.timed) this.scene.remove(t.obj);
    this.timed = []; this.particles = [];
  }
}
