import * as THREE from 'three';
import { Colliders } from '../core/Physics';
import { VFX } from './VFX';
import { events } from '../core/Events';
import { Element } from '../data/items';
import { glow } from '../world/Materials';
import { audio } from '../audio/Audio';
import { settings } from '../core/Settings';

export interface Env {
  ground(x: number, z: number, y: number): number;
  water(x: number, z: number): number; // water surface level or -Infinity
  colliders: Colliders;
  indoor: boolean;
}
export interface HitInfo {
  dmg: number; posture: number; knock: number; dir: THREE.Vector3; source: Actor | null;
  unblockable?: boolean; heavy?: boolean; element?: Element | null; crit?: boolean; skill?: boolean; launch?: boolean; noHitstop?: boolean; pos?: THREE.Vector3; weakpoint?: boolean;
}
export type HitResult = 'hit' | 'blocked' | 'parried' | 'dodged' | 'immune' | 'killed' | 'broken';

let actorId = 0;
export abstract class Actor {
  id = ++actorId;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  facing = 0;
  radius = 0.45; height = 1.8;
  hp = 100; maxHp = 100;
  posture = 0; maxPosture = 100; postureRegenDelay = 0;
  dead = false;
  team: 'player' | 'enemy' = 'enemy';
  grounded = true;
  burn = 0; burnDps = 0; slow = 0; flash = 0;
  level = 1;
  isBoss = false;
  name = '';
  invuln = 0;
  hitIds = new Set<number>(); // per-attack hit registry
  abstract takeHit(h: HitInfo): HitResult;
  center(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }
  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  updateStatus(dt: number) {
    if (this.burn > 0) { this.burn -= dt; this.hp -= this.burnDps * dt; if (this.hp <= 0 && !this.dead) this.onDotDeath(); }
    if (this.slow > 0) this.slow -= dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.invuln = Math.max(0, this.invuln - dt);
  }
  onDotDeath() { this.hp = 1; }
}

interface Projectile {
  mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; radius: number; life: number; team: 'player' | 'enemy';
  hit: Omit<HitInfo, 'dir'>; pierce: boolean; hitSet: Set<number>; color: number; homing?: Actor | null; trailT: number; grav: number; onExpire?: (p: THREE.Vector3) => void; groundHit?: boolean;
}
interface Telegraph {
  mesh: THREE.Mesh; fill: THREE.Mesh; t: number; delay: number; shape: 'circle' | 'rect' | 'cone'; pos: THREE.Vector3; r: number; w: number; len: number; dir: number; arc: number;
  onTrigger: (targets: Actor[]) => void; team: 'player' | 'enemy';
}

export class CombatSystem {
  actors: Actor[] = [];
  projectiles: Projectile[] = [];
  telegraphs: Telegraph[] = [];
  hitstopT = 0;
  slowT = 0; slowScale = 1; slowFx = 0;
  shakeAmt = 0;
  circleGeo = new THREE.CircleGeometry(1, 48);
  ringGeo = new THREE.RingGeometry(0.94, 1, 48);
  planeGeo = new THREE.PlaneGeometry(1, 1);
  constructor(public scene: THREE.Scene, public vfx: VFX, public env: { current: Env }) {}

  add(a: Actor) { if (!this.actors.includes(a)) this.actors.push(a); }
  remove(a: Actor) { const i = this.actors.indexOf(a); if (i >= 0) this.actors.splice(i, 1); }
  enemiesOf(team: string) { return this.actors.filter((a) => a.team !== team && !a.dead); }

  hitstop(t: number) { this.hitstopT = Math.max(this.hitstopT, t); }
  slowmo(scale: number, dur: number) { this.slowScale = scale; this.slowT = Math.max(this.slowT, dur); }
  shake(a: number) { this.shakeAmt = Math.min(2, Math.max(this.shakeAmt, a * settings.cameraShake)); }
  timeScale() {
    if (this.hitstopT > 0) return 0.03;
    if (this.slowT > 0) return this.slowScale;
    return 1;
  }
  /** Update real-time effects (uses real dt). */
  updateTime(rdt: number) {
    this.hitstopT = Math.max(0, this.hitstopT - rdt);
    this.slowT = Math.max(0, this.slowT - rdt);
    this.slowFx += ((this.slowT > 0 ? 1 : 0) - this.slowFx) * Math.min(1, rdt * 8);
    this.shakeAmt = Math.max(0, this.shakeAmt - rdt * 3);
  }

  /** Apply a hit, spawn feedback (numbers, sparks, hitstop). */
  applyHit(target: Actor, h: HitInfo) {
    if (target.dead) return 'immune' as HitResult;
    const r = target.takeHit(h);
    const p = h.pos ?? target.center();
    if (r === 'hit' || r === 'killed' || r === 'broken') {
      const big = h.heavy || h.crit;
      this.vfx.hit(p, h.element ? elementColor(h.element) : (target.team === 'player' ? 0xff4040 : (h.crit ? 0xfff0a0 : 0xffd8a0)), big ? 1.4 : 1, h.dir);
      events.emit('dmgNumber', p, Math.round(h.dmg), h.crit ? 'crit' : target.team === 'player' ? 'player' : h.weakpoint ? 'weak' : 'normal');
      if (!h.noHitstop) this.hitstop(big ? 0.09 : 0.05);
      audio.play(big ? (h.crit ? 'crit' : 'hitHeavy') : 'hit', 0.8);
      if (r === 'broken') {
        audio.play('break'); this.vfx.shockwave(p, 3, 0xffe080, 0.4, true); this.hitstop(0.15); this.shake(0.6);
        events.emit('dmgNumber', p.clone().add(new THREE.Vector3(0, 0.5, 0)), 0, 'broken');
      }
      if (r === 'killed') events.emit('actorKilled', target, h.source);
    } else if (r === 'blocked') {
      this.vfx.emit(p, 10, 0xffe0a0, { speed: 6, life: 0.25, size: 0.15 });
      audio.play('block'); this.hitstop(0.04);
      events.emit('dmgNumber', p, Math.round(h.dmg), 'blocked');
    } else if (r === 'parried') {
      this.vfx.emit(p, 30, 0xfff4c0, { speed: 12, life: 0.4, size: 0.2, grav: 3 });
      this.vfx.flash(p, 1.2, 0xffffff, 0.15);
      this.vfx.shockwave(p, 2.2, 0xffe8a0, 0.35, true);
      audio.play('parry'); this.hitstop(0.12); this.slowmo(0.25, 0.45); this.shake(0.4);
      events.emit('dmgNumber', p, 0, 'parry');
    } else if (r === 'dodged') {
      events.emit('dmgNumber', p, 0, 'dodge');
    }
    return r;
  }

  spawnProjectile(o: { pos: THREE.Vector3; vel: THREE.Vector3; radius?: number; life?: number; team: 'player' | 'enemy'; hit: Omit<HitInfo, 'dir'>; color: number; pierce?: boolean; homing?: Actor | null; size?: number; grav?: number; shape?: 'orb' | 'wave' | 'arrow' | 'blade'; onExpire?: (p: THREE.Vector3) => void }) {
    let mesh: THREE.Object3D;
    const size = o.size ?? 0.3;
    if (o.shape === 'wave') {
      const g = new THREE.TorusGeometry(1.4 * size / 0.3, 0.08, 6, 24, Math.PI * 0.8);
      mesh = new THREE.Mesh(g, glow(o.color, 0.9));
      mesh.rotation.order = 'YXZ';
    } else if (o.shape === 'arrow') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 4), glow(o.color, 0.9));
    } else if (o.shape === 'blade') {
      mesh = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0), glow(o.color, 0.95));
      mesh.scale.set(0.4, 0.4, 2.5);
    } else {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), glow(o.color, 0.95));
    }
    mesh.position.copy(o.pos);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, pos: o.pos.clone(), vel: o.vel.clone(), radius: o.radius ?? 0.5, life: o.life ?? 3, team: o.team, hit: o.hit, pierce: !!o.pierce, hitSet: new Set(), color: o.color, homing: o.homing, trailT: 0, grav: o.grav ?? 0, onExpire: o.onExpire });
  }

  telegraph(o: { shape: 'circle' | 'rect' | 'cone'; pos: THREE.Vector3; r?: number; w?: number; len?: number; dir?: number; arc?: number; delay: number; team?: 'player' | 'enemy'; color?: number; onTrigger: (targets: Actor[]) => void }) {
    const color = o.color ?? 0xff3a2a;
    let geo: THREE.BufferGeometry;
    const r = o.r ?? 3, w = o.w ?? 2, len = o.len ?? 8, arc = o.arc ?? Math.PI / 2;
    if (o.shape === 'circle') geo = this.circleGeo;
    else if (o.shape === 'rect') geo = this.planeGeo;
    else geo = new THREE.CircleGeometry(1, 32, -arc / 2 + Math.PI / 2, arc);
    const base = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false }));
    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    const grp = base;
    base.rotation.x = -Math.PI / 2;
    base.add(fill); fill.position.z = 0.01;
    const gy = this.env.current.ground(o.pos.x, o.pos.z, o.pos.y + 2) + 0.12;
    base.position.set(o.pos.x, gy, o.pos.z);
    const dir = o.dir ?? 0;
    if (o.shape === 'circle') base.scale.set(r, r, 1);
    if (o.shape === 'cone') { base.scale.set(len, len, 1); base.rotation.z = dir + Math.PI; }
    if (o.shape === 'rect') {
      base.scale.set(w, len, 1); base.rotation.z = dir;
      base.position.x += Math.sin(dir) * len / 2; base.position.z += Math.cos(dir) * len / 2;
      base.rotation.z = dir + Math.PI;
    }
    base.renderOrder = 3; fill.renderOrder = 4;
    this.scene.add(grp);
    this.telegraphs.push({ mesh: base, fill, t: 0, delay: o.delay, shape: o.shape, pos: o.pos.clone(), r, w, len, dir, arc, onTrigger: o.onTrigger, team: o.team ?? 'enemy' });
  }
  /** Who is inside a telegraph shape. */
  private inside(t: Telegraph, a: Actor) {
    const dx = a.pos.x - t.pos.x, dz = a.pos.z - t.pos.z;
    if (t.shape === 'circle') return dx * dx + dz * dz < (t.r + a.radius) ** 2;
    const fx = Math.sin(t.dir), fz = Math.cos(t.dir);
    const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (t.shape === 'rect') return along > -a.radius && along < t.len + a.radius && side < t.w / 2 + a.radius;
    const d = Math.hypot(dx, dz);
    if (d > t.len + a.radius) return false;
    const ang = Math.abs(Math.atan2(dx * fz - dz * fx, along));
    return ang < t.arc / 2 + 0.1 || d < 1;
  }

  update(dt: number) {
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.homing && !p.homing.dead) {
        const to = p.homing.center().sub(p.pos);
        const sp = p.vel.length();
        p.vel.lerp(to.normalize().multiplyScalar(sp), Math.min(1, dt * 3));
      }
      p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.vel.lengthSq() > 0.01) { p.mesh.lookAt(p.pos.clone().add(p.vel)); if ((p.mesh as THREE.Mesh).geometry?.type === 'CylinderGeometry') p.mesh.rotateX(Math.PI / 2); }
      p.trailT -= dt;
      if (p.trailT <= 0) { p.trailT = 0.03; this.vfx.emit(p.pos, 1, p.color, { speed: 0.5, up: 0, life: 0.3, size: 0.35, grav: 0 }); }
      let dead = p.life <= 0;
      const gh = this.env.current.ground(p.pos.x, p.pos.z, p.pos.y + 1);
      if (p.pos.y < gh) dead = true;
      if (!dead) for (const a of this.actors) {
        if (a.team === p.team || a.dead || p.hitSet.has(a.id)) continue;
        const c = a.center();
        const rr = p.radius + a.radius + (a.isBoss ? 1.5 : 0);
        if (c.distanceToSquared(p.pos) < rr * rr + (a.height * 0.4) ** 2) {
          p.hitSet.add(a.id);
          this.applyHit(a, { ...p.hit, dir: p.vel.clone().normalize(), pos: p.pos.clone() });
          if (!p.pierce) { dead = true; break; }
        }
      }
      if (dead) {
        p.onExpire?.(p.pos);
        this.vfx.emit(p.pos, 8, p.color, { speed: 4, life: 0.3 });
        this.scene.remove(p.mesh); const m = p.mesh as THREE.Mesh; m.geometry?.dispose();
        this.projectiles.splice(i, 1);
      }
    }
    // telegraphs
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.t += dt;
      const k = Math.min(1, t.t / t.delay);
      if (t.shape === 'circle') t.fill.scale.setScalar(k);
      else if (t.shape === 'cone') t.fill.scale.setScalar(k);
      else { t.fill.scale.set(1, k, 1); t.fill.position.y = -(1 - k) / 2; }
      (t.fill.material as THREE.MeshBasicMaterial).opacity = 0.25 + k * 0.35;
      if (k >= 1) {
        const targets = this.actors.filter((a) => a.team !== t.team && !a.dead && this.inside(t, a));
        t.onTrigger(targets);
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose(); (t.fill.material as THREE.Material).dispose();
        if (t.shape === 'cone') t.mesh.geometry.dispose();
        this.telegraphs.splice(i, 1);
      }
    }
  }
  clear() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const t of this.telegraphs) this.scene.remove(t.mesh);
    this.projectiles = []; this.telegraphs = [];
  }
}
export function elementColor(e: Element) { return { flame: 0xff6a20, frost: 0x80d8ff, storm: 0xb080ff, shadow: 0xc040ff, aether: 0x40ffe0 }[e]; }
