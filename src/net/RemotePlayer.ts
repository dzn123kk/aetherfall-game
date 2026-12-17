import * as THREE from 'three';
import { buildHumanoid, buildWeapon, WeaponMesh, WeaponKind } from '../entities/Models';
import { HumanoidRig, LocoState } from '../entities/Rig';
import { lookSpec, Look, TRAILS } from '../data/skins';
import { Trail, VFX } from '../combat/VFX';
import { dampAngle } from '../core/math';
import type { Swing } from '../combat/Moves';

export interface NetLook extends Look { wt: string; gc: number }
export const EMOTES: [string, string][] = [['wave', '👋'], ['cheer', '🎉'], ['bow', '🙇'], ['laugh', '😂'], ['heart', '❤️'], ['skull', '💀'], ['fire', '🔥'], ['gg', 'GG']];

export function textSprite(text: string, sub: string, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d')!;
  x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,0.8)'; x.strokeText(text, 256, 48); x.fillStyle = color; x.fillText(text, 256, 48);
  if (sub) { x.font = '600 34px sans-serif'; x.lineWidth = 7; x.strokeText(sub, 256, 102); x.fillStyle = '#9fe8ff'; x.fillText(sub, 256, 102); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set(2.4, 0.6, 1); sp.renderOrder = 10;
  return sp;
}

/** A friend's avatar: interpolated position, locomotion pose, replayed sword swings, name tag and emotes. */
export class RemotePlayer {
  rig!: HumanoidRig;
  weapon: WeaponMesh | null = null;
  trail: Trail;
  tag: THREE.Sprite | null = null;
  emoteSp: THREE.Sprite | null = null; emoteT = 0;
  pos = new THREE.Vector3(); target = new THREE.Vector3(); facing = 0; targetFacing = 0;
  ls: LocoState = 'idle'; hs = 0; extra = 0;
  ctx = 'world'; hp = 1;
  swing: { sw: Swing; dur: number; t: number } | null = null;
  t = 0; seen = false; lookKey = '';
  constructor(public id: string, public name: string, public level: number, public look: NetLook, private scene: THREE.Scene, private vfx: VFX) {
    this.trail = new Trail(scene, 0x9fe8ff);
    this.build();
  }
  build() {
    const key = JSON.stringify(this.look);
    if (key === this.lookKey) return;
    this.lookKey = key;
    const vis = this.rig?.root.visible ?? false;
    this.rig?.root.removeFromParent();
    this.rig = buildHumanoid(lookSpec(this.look));
    this.rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    const wt = (['katana', 'dual', 'long', 'great'].includes(this.look.wt) ? this.look.wt : 'katana') as WeaponKind;
    this.weapon = buildWeapon(wt, { glowColor: this.look.gc >= 0 ? this.look.gc : undefined });
    this.rig.handR.add(this.weapon.group); this.weapon.group.position.set(0, -0.02, 0);
    const tr = TRAILS.find((x) => x.id === this.look.trail);
    this.trail.setColor(tr && tr.color >= 0 ? tr.color : this.look.gc >= 0 ? this.look.gc : 0x9fe8ff);
    this.setName(this.name, this.level);
    this.rig.root.visible = vis;
    this.rig.root.position.copy(this.pos);
    this.scene.add(this.rig.root);
  }
  setName(name: string, level: number) {
    this.name = name; this.level = level;
    if (this.tag) { this.tag.removeFromParent(); (this.tag.material as THREE.SpriteMaterial).map?.dispose(); }
    this.tag = textSprite(name, `Nv. ${level}`);
    this.tag.position.y = 2.35;
    this.rig.root.add(this.tag);
  }
  setState(m: { x: number; y: number; z: number; f: number; ls: LocoState; hs: number; ex: number; ctx: string; hp: number }) {
    this.target.set(m.x, m.y, m.z); this.targetFacing = m.f; this.ls = m.ls; this.hs = m.hs; this.extra = m.ex; this.hp = m.hp;
    if (m.ctx !== this.ctx || !this.seen) { this.pos.copy(this.target); this.facing = m.f; }
    this.ctx = m.ctx; this.seen = true;
  }
  playSwing(sw: Swing, dur: number, heavy: boolean) {
    this.swing = { sw, dur: Math.max(0.08, dur), t: 0 };
    const f = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    const rightW = new THREE.Vector3(-Math.cos(this.facing), 0, Math.sin(this.facing));
    const r = rightW.multiplyScalar(Math.cos(sw.tilt)).add(new THREE.Vector3(0, Math.sin(sw.tilt), 0)).normalize();
    const center = this.pos.clone().add(new THREE.Vector3(0, sw.h, 0)).addScaledVector(f, 0.3);
    this.vfx.slash(center, f, r, sw.a0, sw.a1, 0.5, 1.6 + (heavy ? 0.4 : 0), this.trail.mat.uniforms.uColor.value.getHex(), heavy ? 0.36 : 0.26);
  }
  emote(sym: string) {
    if (this.emoteSp) this.emoteSp.removeFromParent();
    this.emoteSp = textSprite(sym, '');
    this.emoteSp.scale.set(3.2, 0.8, 1); this.emoteSp.position.y = 3.0;
    this.rig.root.add(this.emoteSp); this.emoteT = 3.5;
  }
  update(dt: number, visible: boolean) {
    this.t += dt;
    this.rig.root.visible = visible && this.seen;
    if (!this.rig.root.visible) { this.trail.update(false, this.pos, this.pos); return; }
    const k = 1 - Math.exp(-dt * 12);
    if (this.pos.distanceTo(this.target) > 25) this.pos.copy(this.target); else this.pos.lerp(this.target, k);
    this.facing = dampAngle(this.facing, this.targetFacing, 14, dt);
    const rig = this.rig;
    rig.root.position.copy(this.pos); rig.root.rotation.y = this.facing;
    if (this.ls === 'mounted') rig.root.position.y += 0.4;
    rig.armR.active = false; rig.armL.active = false; rig.twist = 0; rig.lean = 0;
    rig.pose(dt, this.swing && this.ls === 'block' ? 'idle' : this.ls, this.hs, this.t, this.extra);
    let trailOn = false;
    if (this.swing) {
      const s = this.swing; s.t += dt;
      const p = Math.min(1, s.t / s.dur);
      const ease = 1 - Math.pow(1 - p, 2.2);
      const ang = s.sw.a0 + (s.sw.a1 - s.sw.a0) * ease;
      const ct = Math.cos(s.sw.tilt), st = Math.sin(s.sw.tilt);
      const blade = new THREE.Vector3(-ct * Math.sin(ang), st * Math.sin(ang), Math.cos(ang)).normalize();
      rig.armR.active = true; rig.armR.blade.copy(blade);
      rig.armR.pos.set(-0.09 * (1 - Math.abs(st)), s.sw.h, 0.05).addScaledVector(blade, 0.52);
      rig.twist = -Math.sin(ang) * ct * 0.5;
      trailOn = p < 1;
      if (s.t > s.dur + 0.25) this.swing = null;
    } else if (this.ls === 'idle' || this.ls === 'move') {
      rig.armR.active = true; rig.armR.pos.set(-0.28, 0.98 + Math.sin(this.t * 2) * 0.02, 0.28); rig.armR.blade.set(-0.15, -0.28, 1).normalize();
    }
    rig.apply(dt, 20, this.hs, this.t);
    if (this.weapon) {
      this.weapon.group.updateWorldMatrix(true, false);
      const a = new THREE.Vector3(0, 0, 0.25).applyMatrix4(this.weapon.group.matrixWorld);
      const b = new THREE.Vector3(0, 0, this.weapon.length).applyMatrix4(this.weapon.group.matrixWorld);
      this.trail.update(trailOn, a, b);
    }
    if (this.emoteSp) { this.emoteT -= dt; this.emoteSp.position.y = 3.0 + Math.sin(this.t * 4) * 0.08; if (this.emoteT <= 0) { this.emoteSp.removeFromParent(); this.emoteSp = null; } }
  }
  dispose() {
    this.rig.root.removeFromParent();
    this.trail.update(false, this.pos, this.pos);
    (this.trail as any).mesh?.removeFromParent?.();
  }
}
