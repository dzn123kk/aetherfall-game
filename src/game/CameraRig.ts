import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import { settings } from '../core/Settings';
import type { Game } from './Game';

const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();

/** Third-person orbit camera with lock-on, collision, cinematic shots and shake. */
export class CameraRig {
  yaw = 0; pitch = 0.28; dist = 6.5; wantDist = 6.5;
  target = new THREE.Vector3();
  cine: { pos: THREE.Vector3; look: THREE.Vector3; t: number; dur: number } | null = null;
  shakeT = 0;
  fov = 60;
  autoT = 0;
  constructor(public game: Game) {}
  get cam() { return this.game.engine.camera; }
  snapBehind(facing: number) { this.yaw = facing + Math.PI; }
  cinematic(pos: THREE.Vector3, look: THREE.Vector3, dur: number) { this.cine = { pos: pos.clone(), look: look.clone(), t: 0, dur }; }
  update(rdt: number) {
    const g = this.game, p = g.player, inp = g.input;
    const sens = settings.sensitivity;
    const lx = inp.lookX * 0.0024 * sens, ly = inp.lookY * 0.0024 * sens * (settings.invertY ? -1 : 1);
    if (!g.uiBlocking()) {
      this.yaw -= lx; this.pitch = clamp(this.pitch + ly, -0.5, 1.25);
      if (inp.wheel) this.wantDist = clamp(this.wantDist + Math.sign(inp.wheel) * 0.8, 2.5, 14);
    }
    if (Math.abs(lx) + Math.abs(ly) > 0.0001) this.autoT = 0; else this.autoT += rdt;
    // lock-on framing
    const lock = p.lockTarget;
    if (lock && !lock.dead) {
      _d.set(lock.pos.x - p.pos.x, 0, lock.pos.z - p.pos.z);
      const want = Math.atan2(-_d.x, -_d.z);
      this.yaw = dampAngle(this.yaw, want, 6, rdt);
      const big = lock.isBoss ? 0.32 : 0.22;
      this.pitch = damp(this.pitch, big, 3, rdt);
    }
    const mounted = p.mounted;
    const base = mounted ? Math.max(this.wantDist, 8) : this.wantDist;
    const combatExtra = g.inCombat ? 1 : 0;
    const bossExtra = g.activeBoss() ? 3 : 0;
    const d = base + combatExtra + bossExtra;
    const h = mounted ? 2.4 : 1.55;
    _t.set(p.pos.x, p.pos.y + h, p.pos.z);
    this.target.x = damp(this.target.x, _t.x, 18, rdt); this.target.z = damp(this.target.z, _t.z, 18, rdt);
    this.target.y = damp(this.target.y, _t.y, 10, rdt);
    const cp = Math.cos(this.pitch);
    _d.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    // collision: terrain samples & boxes
    let maxD = d;
    for (let i = 1; i <= 8; i++) {
      const k = (i / 8) * d;
      _p.copy(this.target).addScaledVector(_d, k);
      const gh = g.env.ground(_p.x, _p.z, _p.y + 50) + 0.35;
      if (_p.y < gh) { maxD = Math.max(1.2, k - d / 8); break; }
    }
    _p.copy(this.target).addScaledVector(_d, maxD);
    const hit = g.colliders.raycast(this.target, _p);
    if (hit < 1) maxD = Math.max(1.0, maxD * hit - 0.3);
    this.dist = maxD < this.dist ? damp(this.dist, maxD, 25, rdt) : damp(this.dist, maxD, 4, rdt);
    const cam = this.cam;
    if (this.cine) {
      this.cine.t += rdt;
      cam.position.lerp(this.cine.pos, 1 - Math.exp(-3 * rdt));
      cam.lookAt(this.cine.look);
      if (this.cine.t > this.cine.dur) this.cine = null;
    } else {
      cam.position.copy(this.target).addScaledVector(_d, this.dist);
      // keep above water surface slightly to avoid clipping plane
      const wl = g.env.water(cam.position.x, cam.position.z);
      if (Math.abs(cam.position.y - wl) < 0.15) cam.position.y = wl + (cam.position.y > wl ? 0.15 : -0.15);
      if (lock && !lock.dead) {
        _p.copy(this.target).lerp(_t.set(lock.pos.x, lock.pos.y + lock.height * 0.5, lock.pos.z), 0.3);
        cam.lookAt(_p);
      } else if (g.ui?.previewing()) {
        // wardrobe preview: slide the view so the character stands left of the menu panel
        const w = window.innerWidth > window.innerHeight * 1.2 ? 1.25 : 0;
        _t.set(_d.z, 0, -_d.x).normalize().multiplyScalar(w);
        cam.position.add(_t); _p.copy(this.target).add(_t); _p.y += 0.25; cam.lookAt(_p);
      } else cam.lookAt(this.target);
    }
    // shake
    const s = g.combat.shakeAmt;
    if (s > 0.001) {
      this.shakeT += rdt * 60;
      cam.position.x += (Math.sin(this.shakeT * 1.3) * 0.5 + Math.sin(this.shakeT * 2.9) * 0.5) * s * 0.25;
      cam.position.y += (Math.sin(this.shakeT * 1.7) * 0.5 + Math.sin(this.shakeT * 3.3) * 0.5) * s * 0.25;
    }
    // dynamic fov
    const speed = Math.hypot(p.vel.x, p.vel.z);
    let fov = 60 + clamp((speed - 6) * 0.9, 0, 9);
    fov -= g.combat.slowFx * 6;
    if (p.state === 'charge') fov -= 4;
    this.fov = damp(this.fov, fov, 5, rdt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    g.underwater = cam.position.y < g.env.water(cam.position.x, cam.position.z) - 0.05;
  }
}
