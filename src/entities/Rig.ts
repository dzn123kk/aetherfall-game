import * as THREE from 'three';
import { damp } from '../core/math';

export type LocoState = 'idle' | 'move' | 'air' | 'swim' | 'climb' | 'mounted' | 'dodge' | 'stagger' | 'dead' | 'broken' | 'cast' | 'block' | 'kneel';
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = v3(), _b = v3(), _c = v3(), _d = v3(), _e = v3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

export interface ArmTarget { pos: THREE.Vector3; blade: THREE.Vector3; active: boolean }

/** Humanoid skeleton made of a joint hierarchy, animated procedurally (FK poses + 2-bone IK arms). */
export class HumanoidRig {
  root = new THREE.Group(); // at feet, faces +Z
  body = new THREE.Group(); // for whole-body rolls/pitch
  hips = new THREE.Group(); spine = new THREE.Group(); chest = new THREE.Group(); neck = new THREE.Group(); head = new THREE.Group();
  shoulderR = new THREE.Group(); upperArmR = new THREE.Group(); foreArmR = new THREE.Group(); handR = new THREE.Group();
  shoulderL = new THREE.Group(); upperArmL = new THREE.Group(); foreArmL = new THREE.Group(); handL = new THREE.Group();
  thighR = new THREE.Group(); shinR = new THREE.Group(); footR = new THREE.Group();
  thighL = new THREE.Group(); shinL = new THREE.Group(); footL = new THREE.Group();
  back = new THREE.Group(); // weapon sheath socket
  capeJoints: THREE.Group[] = [];
  upper = 0.3; lower = 0.28; hipY = 0.95;
  phase = 0;
  targets = new Map<THREE.Object3D, [number, number, number]>();
  armR: ArmTarget = { pos: v3(), blade: v3(0, 0, 1), active: false };
  armL: ArmTarget = { pos: v3(), blade: v3(0, 0, 1), active: false };
  private smR = v3(); private smL = v3(); private smBR = v3(0, 0, 1); private smBL = v3(0, 0, 1);
  private ikWR = 0; private ikWL = 0;
  hipsOffsetY = 0;
  lean = 0; twist = 0;
  constructor(public scale = 1, opts: { upper?: number; lower?: number; hipY?: number; shoulderW?: number } = {}) {
    this.upper = opts.upper ?? 0.3; this.lower = opts.lower ?? 0.28; this.hipY = opts.hipY ?? 0.95;
    const sw = opts.shoulderW ?? 0.21;
    this.root.add(this.body);
    this.body.add(this.hips); this.hips.position.y = this.hipY;
    this.hips.add(this.spine); this.spine.position.y = 0.12;
    this.spine.add(this.chest); this.chest.position.y = 0.22;
    this.chest.add(this.neck); this.neck.position.y = 0.26;
    this.neck.add(this.head); this.head.position.y = 0.08;
    this.chest.add(this.back); this.back.position.set(0, 0.08, -0.16);
    for (const [s, sh, ua, fa, hd] of [[-1, this.shoulderR, this.upperArmR, this.foreArmR, this.handR], [1, this.shoulderL, this.upperArmL, this.foreArmL, this.handL]] as [number, THREE.Group, THREE.Group, THREE.Group, THREE.Group][]) {
      this.chest.add(sh); sh.position.set(s * sw, 0.17, 0);
      sh.add(ua); ua.add(fa); fa.position.y = -this.upper; fa.add(hd); hd.position.y = -this.lower;
    }
    for (const [s, th, sn, ft] of [[-1, this.thighR, this.shinR, this.footR], [1, this.thighL, this.shinL, this.footL]] as [number, THREE.Group, THREE.Group, THREE.Group][]) {
      this.hips.add(th); th.position.set(s * 0.1, -0.04, 0);
      th.add(sn); sn.position.y = -(this.hipY - 0.04) / 2;
      sn.add(ft); ft.position.y = -(this.hipY - 0.04) / 2 + 0.04;
    }
    this.root.scale.setScalar(scale);
  }
  addCape(len = 3, segLen = 0.25, width = 0.4, mat?: THREE.Material) {
    let parent: THREE.Object3D = this.chest;
    for (let i = 0; i < len; i++) {
      const j = new THREE.Group();
      j.position.set(0, i === 0 ? 0.2 : -segLen, i === 0 ? -0.15 : 0);
      parent.add(j);
      if (mat) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(width * (1 + i * 0.12), segLen + 0.02, 0.03), mat);
        m.position.y = -segLen / 2; m.castShadow = true; j.add(m);
      }
      this.capeJoints.push(j); parent = j;
    }
  }
  private set(j: THREE.Object3D, x: number, y = 0, z = 0) { this.targets.set(j, [x, y, z]); }

  /** Compute FK pose targets for the base locomotion layer. */
  pose(dt: number, state: LocoState, speed: number, t: number, extra = 0) {
    this.targets.clear();
    const all = [this.body, this.hips, this.spine, this.chest, this.neck, this.head, this.upperArmR, this.foreArmR, this.handR, this.upperArmL, this.foreArmL, this.handL, this.thighR, this.shinR, this.footR, this.thighL, this.shinL, this.footL];
    for (const j of all) this.set(j, 0, 0, 0);
    let hipY = 0;
    const run = Math.min(1, speed / 7);
    switch (state) {
      case 'idle': {
        const b = Math.sin(t * 2) * 0.03;
        this.set(this.chest, b, 0, 0); this.set(this.spine, 0.04);
        this.set(this.upperArmR, 0.05, 0, -0.12); this.set(this.upperArmL, 0.05, 0, 0.12);
        this.set(this.foreArmR, -0.2); this.set(this.foreArmL, -0.2);
        this.set(this.thighR, 0.03, 0.1, -0.04); this.set(this.thighL, -0.05, -0.1, 0.04);
        this.set(this.shinR, 0.06); this.set(this.shinL, 0.1);
        hipY = -0.01 + b * 0.2;
        break;
      }
      case 'move': {
        const freq = 1.6 + run * 1.3;
        this.phase += dt * (speed * 1.25 + 0.5) * freq / Math.max(0.6, this.scale) / 2.2;
        const p = this.phase;
        const amp = 0.45 + run * 0.45;
        const s = Math.sin(p), c = Math.cos(p);
        this.set(this.thighR, -s * amp, 0, 0); this.set(this.thighL, s * amp, 0, 0);
        this.set(this.shinR, Math.max(0, c) * amp * 1.6 + 0.1); this.set(this.shinL, Math.max(0, -c) * amp * 1.6 + 0.1);
        this.set(this.footR, -0.1 + s * 0.2); this.set(this.footL, -0.1 - s * 0.2);
        this.set(this.upperArmR, s * amp * 0.8, 0, -0.1 - run * 0.1); this.set(this.upperArmL, -s * amp * 0.8, 0, 0.1 + run * 0.1);
        this.set(this.foreArmR, -0.3 - run * 0.9); this.set(this.foreArmL, -0.3 - run * 0.9);
        this.set(this.spine, 0.06 + run * 0.18, s * 0.12 * run, 0);
        this.set(this.chest, 0.02, -s * 0.18, 0);
        this.set(this.hips, 0, s * 0.12, 0);
        this.set(this.head, -run * 0.12);
        hipY = Math.abs(Math.sin(p)) * 0.05 * (0.5 + run) - run * 0.06;
        break;
      }
      case 'air': {
        const up = extra; // vertical velocity
        this.set(this.thighR, -0.9, 0, -0.05); this.set(this.shinR, 1.4);
        this.set(this.thighL, -0.2, 0, 0.05); this.set(this.shinL, 0.5);
        this.set(this.upperArmR, -0.4, 0, -0.6 - (up > 0 ? 0.3 : 0)); this.set(this.upperArmL, -0.4, 0, 0.6 + (up > 0 ? 0.3 : 0));
        this.set(this.foreArmR, -0.6); this.set(this.foreArmL, -0.6);
        this.set(this.spine, 0.15);
        break;
      }
      case 'swim': {
        this.phase += dt * (1.5 + speed * 0.5);
        const s = Math.sin(this.phase * 2);
        this.set(this.body, -1.25 * Math.min(1, 0.3 + speed / 4));
        this.set(this.thighR, s * 0.4); this.set(this.thighL, -s * 0.4); this.set(this.shinR, 0.3); this.set(this.shinL, 0.3);
        const a = Math.sin(this.phase);
        this.set(this.upperArmR, -2.6 + a * 0.9, 0, -0.6 - a * 0.5); this.set(this.upperArmL, -2.6 + a * 0.9, 0, 0.6 + a * 0.5);
        this.set(this.foreArmR, -0.3); this.set(this.foreArmL, -0.3);
        this.set(this.head, 0.9 * Math.min(1, 0.3 + speed / 4));
        hipY = -0.75;
        break;
      }
      case 'climb': {
        this.phase += dt * speed * 3;
        const s = Math.sin(this.phase);
        this.set(this.upperArmR, -2.5 + s * 0.4, 0, -0.3); this.set(this.upperArmL, -2.5 - s * 0.4, 0, 0.3);
        this.set(this.foreArmR, -0.6 - s * 0.3); this.set(this.foreArmL, -0.6 + s * 0.3);
        this.set(this.thighR, -0.7 - s * 0.5, 0, -0.2); this.set(this.thighL, -0.7 + s * 0.5, 0, 0.2);
        this.set(this.shinR, 1.0 + s * 0.3); this.set(this.shinL, 1.0 - s * 0.3);
        this.set(this.spine, 0.2);
        break;
      }
      case 'mounted': {
        this.set(this.thighR, -1.3, 0, -0.5); this.set(this.thighL, -1.3, 0, 0.5);
        this.set(this.shinR, 1.3); this.set(this.shinL, 1.3);
        this.set(this.upperArmR, -0.7, 0, -0.1); this.set(this.upperArmL, -0.7, 0, 0.1);
        this.set(this.foreArmR, -0.8); this.set(this.foreArmL, -0.8);
        this.set(this.spine, 0.2 + Math.sin(t * 9) * 0.03 * Math.min(1, speed / 10));
        break;
      }
      case 'dodge': {
        // extra = progress 0..1 ; forward roll
        const r = Math.sin(Math.min(1, extra) * Math.PI);
        this.set(this.body, extra * Math.PI * 2 * 0.98);
        this.set(this.thighR, -1.6 * r); this.set(this.thighL, -1.6 * r);
        this.set(this.shinR, 2.0 * r); this.set(this.shinL, 2.0 * r);
        this.set(this.spine, 0.7 * r); this.set(this.head, 0.4 * r);
        this.set(this.upperArmR, -1.2 * r, 0, -0.3); this.set(this.upperArmL, -1.2 * r, 0, 0.3); this.set(this.foreArmR, -1.2 * r); this.set(this.foreArmL, -1.2 * r);
        hipY = -0.45 * r;
        break;
      }
      case 'stagger': {
        this.set(this.spine, -0.35); this.set(this.chest, -0.2, 0.2); this.set(this.head, -0.3);
        this.set(this.upperArmR, 0.3, 0, -0.5); this.set(this.upperArmL, 0.3, 0, 0.5);
        this.set(this.thighR, 0.2); this.set(this.thighL, -0.4); this.set(this.shinL, 0.4);
        break;
      }
      case 'broken': case 'kneel': {
        this.set(this.spine, 0.5); this.set(this.chest, 0.2); this.set(this.head, 0.4);
        this.set(this.thighR, -1.5); this.set(this.shinR, 1.5); this.set(this.thighL, 0.0); this.set(this.shinL, 1.6); this.set(this.footL, -0.4);
        this.set(this.upperArmR, 0.2, 0, -0.2); this.set(this.upperArmL, -0.5, 0, 0.2); this.set(this.foreArmL, -0.8);
        hipY = -0.42 + Math.sin(t * 3) * 0.01;
        break;
      }
      case 'dead': {
        this.set(this.body, -1.5);
        this.set(this.upperArmR, -0.2, 0, -1.2); this.set(this.upperArmL, -0.2, 0, 1.2);
        this.set(this.thighR, 0.1, 0, -0.15); this.set(this.thighL, -0.1, 0, 0.15);
        hipY = -0.78;
        break;
      }
      case 'cast': {
        this.set(this.upperArmR, -1.4, 0, -0.2); this.set(this.upperArmL, -1.4, 0, 0.2);
        this.set(this.foreArmR, -0.2); this.set(this.foreArmL, -0.2);
        this.set(this.spine, -0.1); this.set(this.thighR, 0.2); this.set(this.thighL, -0.2);
        hipY = -0.03;
        break;
      }
      case 'block': {
        this.set(this.thighR, 0.35, 0, -0.1); this.set(this.thighL, -0.35, 0, 0.1); this.set(this.shinR, 0.4); this.set(this.shinL, 0.25);
        this.set(this.spine, 0.12); hipY = -0.07;
        break;
      }
    }
    // global lean/twist overrides from actions (e.g., attacks)
    const sp = this.targets.get(this.spine)!; sp[0] += this.lean; sp[1] += this.twist * 0.5;
    const ch = this.targets.get(this.chest)!; ch[1] += this.twist * 0.5;
    this.hipsOffsetY = damp(this.hipsOffsetY, hipY, 12, dt);
  }

  /** Apply smoothed pose targets and IK, plus cape secondary motion. */
  apply(dt: number, lambda = 14, capeVel = 0, t = 0) {
    for (const [j, [x, y, z]] of this.targets) {
      // body roll uses fast tracking for dodge
      const l = j === this.body ? lambda * 1.5 : lambda;
      j.rotation.x = damp(j.rotation.x, x, l, dt);
      j.rotation.y = damp(j.rotation.y, y, l, dt);
      j.rotation.z = damp(j.rotation.z, z, l, dt);
    }
    this.hips.position.y = this.hipY + this.hipsOffsetY;
    this.ikWR = damp(this.ikWR, this.armR.active ? 1 : 0, 22, dt);
    this.ikWL = damp(this.ikWL, this.armL.active ? 1 : 0, 22, dt);
    if (this.ikWR > 0.01 || this.ikWL > 0.01) {
      this.root.updateMatrixWorld(true);
      if (this.ikWR > 0.01) this.solveArm(this.shoulderR, this.upperArmR, this.foreArmR, this.handR, this.armR, this.smR, this.smBR, this.ikWR, -1, dt);
      if (this.ikWL > 0.01) this.solveArm(this.shoulderL, this.upperArmL, this.foreArmL, this.handL, this.armL, this.smL, this.smBL, this.ikWL, 1, dt);
    }
    // cape
    for (let i = 0; i < this.capeJoints.length; i++) {
      const j = this.capeJoints[i];
      const target = 0.15 + capeVel * 0.12 * (i + 1) * 0.6 + Math.sin(t * 3 + i) * 0.04 * (1 + capeVel * 0.3);
      j.rotation.x = damp(j.rotation.x, Math.min(1.3, target), 8, dt);
    }
  }

  /** Two-bone IK: target and blade dir given in ROOT (character) local space. */
  private solveArm(sh: THREE.Object3D, ua: THREE.Object3D, fa: THREE.Object3D, hand: THREE.Object3D, tgt: ArmTarget, sm: THREE.Vector3, smB: THREE.Vector3, w: number, side: number, dt: number) {
    if (tgt.active) {
      if (w < 0.12) { sm.copy(tgt.pos); smB.copy(tgt.blade); }
      else { sm.lerp(tgt.pos, 1 - Math.exp(-30 * dt)); smB.lerp(tgt.blade, 1 - Math.exp(-30 * dt)).normalize(); }
    }
    // target to world, then to shoulder-local space
    const tw = _a.copy(sm).applyMatrix4(this.root.matrixWorld);
    const shInv = _m.copy(sh.matrixWorld).invert();
    const T = tw.applyMatrix4(shInv); // shoulder local (scaled with rig, rig scale cancels in local)
    const a = this.upper, b = this.lower;
    let d = T.length();
    d = Math.min(Math.max(d, Math.abs(a - b) + 0.01), (a + b) * 0.999);
    const n = _b.copy(T).normalize();
    // pole: elbow down/back & outward
    const pole = _c.set(side * 0.6, -0.6, -0.7);
    pole.sub(_d.copy(n).multiplyScalar(pole.dot(n))).normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const E = _d.copy(n).multiplyScalar(cosA * a).addScaledVector(pole, sinA * a);
    // upper arm rotation: DOWN -> E dir
    const qU = _q.setFromUnitVectors(DOWN, _e.copy(E).normalize());
    const Tt = _a.copy(n).multiplyScalar(d);
    const fdir = Tt.sub(E).normalize(); // forearm dir in shoulder space
    const qUinv = _q2.copy(qU).invert();
    const fLocal = fdir.clone().applyQuaternion(qUinv);
    const qF = new THREE.Quaternion().setFromUnitVectors(DOWN, fLocal);
    // blend with FK
    const fkU = new THREE.Quaternion().setFromEuler(ua.rotation);
    const fkF = new THREE.Quaternion().setFromEuler(fa.rotation);
    ua.quaternion.copy(fkU).slerp(qU, w);
    fa.quaternion.copy(fkF).slerp(qF, w);
    // hand orientation: blade (+Z of hand) along smB (char space)
    ua.updateMatrixWorld(true);
    const bw = _e.copy(smB).transformDirection(this.root.matrixWorld);
    const handParentInv = new THREE.Matrix4().copy(fa.matrixWorld).invert();
    const bl = bw.transformDirection(handParentInv).normalize();
    const forearmDownLocal = new THREE.Vector3(0, -1, 0);
    const x = new THREE.Vector3().crossVectors(forearmDownLocal, bl);
    if (x.lengthSq() < 1e-5) x.set(1, 0, 0); x.normalize();
    const y = new THREE.Vector3().crossVectors(bl, x).normalize();
    const hq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, bl));
    hand.quaternion.copy(new THREE.Quaternion().setFromEuler(hand.rotation)).slerp(hq, w);
  }
}

/** Four-legged rig (wolves, hounds, mounts). Faces +Z. */
export class QuadRig {
  root = new THREE.Group(); body = new THREE.Group(); neck = new THREE.Group(); head = new THREE.Group(); tail: THREE.Group[] = [];
  legs: { upper: THREE.Group; lower: THREE.Group; phaseOff: number }[] = [];
  phase = 0; bodyY: number;
  jaw = new THREE.Group();
  constructor(public scale = 1, public len = 1.0, height = 0.75) {
    this.bodyY = height;
    this.root.add(this.body); this.body.position.y = height;
    this.body.add(this.neck); this.neck.position.set(0, 0.1, len * 0.55);
    this.neck.add(this.head); this.head.position.set(0, 0.25, 0.15);
    this.head.add(this.jaw); this.jaw.position.set(0, -0.06, 0.1);
    const offs = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
    const pos = [[-0.18, len * 0.42], [0.18, len * 0.42], [-0.18, -len * 0.42], [0.18, -len * 0.42]];
    pos.forEach(([x, z], i) => {
      const u = new THREE.Group(); u.position.set(x, -0.05, z); this.body.add(u);
      const l = new THREE.Group(); l.position.y = -height * 0.5; u.add(l);
      this.legs.push({ upper: u, lower: l, phaseOff: offs[i] });
    });
    let p: THREE.Object3D = this.body;
    for (let i = 0; i < 3; i++) { const t = new THREE.Group(); t.position.set(0, i === 0 ? 0.08 : 0, i === 0 ? -len * 0.55 : -0.22); p.add(t); this.tail.push(t); p = t; }
    this.root.scale.setScalar(scale);
  }
  update(dt: number, speed: number, t: number, state: 'move' | 'idle' | 'attack' | 'dead' | 'stagger' | 'air', attackT = 0) {
    const run = Math.min(1, speed / 9);
    this.phase += dt * (2 + speed * 1.1) / this.scale;
    const amp = speed > 0.3 ? 0.5 + run * 0.4 : 0;
    this.legs.forEach((lg, i) => {
      const s = Math.sin(this.phase + lg.phaseOff * (run > 0.6 ? 0.5 : 1));
      lg.upper.rotation.x = damp(lg.upper.rotation.x, state === 'air' ? (i < 2 ? -0.8 : 0.8) : s * amp, 15, dt);
      lg.lower.rotation.x = damp(lg.lower.rotation.x, state === 'air' ? 0.8 : Math.max(0, Math.cos(this.phase + lg.phaseOff)) * amp * (i < 2 ? -1 : 1) * 0.8, 15, dt);
    });
    let pitch = Math.sin(this.phase * 2) * 0.04 * run, y = this.bodyY + Math.abs(Math.sin(this.phase)) * 0.06 * run;
    let neckX = -0.2 - run * 0.15, jaw = 0;
    if (state === 'attack') { pitch = -Math.sin(attackT * Math.PI) * 0.3; neckX = 0.3 * Math.sin(attackT * Math.PI); jaw = 0.6 * Math.sin(attackT * Math.PI); }
    if (state === 'stagger') { pitch = 0.25; }
    if (state === 'dead') { this.body.rotation.z = damp(this.body.rotation.z, 1.5, 6, dt); y = this.bodyY * 0.35; }
    else this.body.rotation.z = damp(this.body.rotation.z, 0, 6, dt);
    if (state === 'idle') neckX = -0.1 + Math.sin(t * 1.5) * 0.05;
    this.body.rotation.x = damp(this.body.rotation.x, pitch, 10, dt);
    this.body.position.y = damp(this.body.position.y, y, 12, dt);
    this.neck.rotation.x = damp(this.neck.rotation.x, neckX, 10, dt);
    this.jaw.rotation.x = damp(this.jaw.rotation.x, jaw, 20, dt);
    this.tail.forEach((tj, i) => { tj.rotation.y = Math.sin(t * 4 + i) * 0.3 * (0.4 + run); tj.rotation.x = 0.3 - run * 0.2; });
  }
}
