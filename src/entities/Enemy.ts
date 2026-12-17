import * as THREE from 'three';
import type { Game } from '../game/Game';
import { Actor, HitInfo, HitResult, elementColor } from '../combat/Combat';
import { HumanoidRig, QuadRig, LocoState } from './Rig';
import { buildHumanoid, buildQuad, buildWeapon, WeaponMesh } from './Models';
import { EnemyDef, EnemyAttack } from '../data/enemies';
import { Swing } from '../combat/Moves';
import { clamp, damp, dampAngle, angleDiff } from '../core/math';
import { audio } from '../audio/Audio';
import { glow } from '../world/Materials';
import { events } from '../core/Events';

type EState = 'idle' | 'alert' | 'chase' | 'strafe' | 'attack' | 'block' | 'dodge' | 'stagger' | 'broken' | 'dead' | 'air' | 'return';
const _v = new THREE.Vector3();

export function swingPoint(sw: Swing, a: number, outPos: THREE.Vector3, outBlade: THREE.Vector3, R = 0.52) {
  const ct = Math.cos(sw.tilt), st = Math.sin(sw.tilt);
  const ca = Math.cos(a), sa = Math.sin(a);
  outBlade.set(-ct * sa, st * sa, ca).normalize();
  outPos.set(-0.09 * (1 - Math.abs(st)), sw.h, 0.05).addScaledVector(outBlade, R);
}

export class Enemy extends Actor {
  def: EnemyDef;
  human: HumanoidRig | null = null; quad: QuadRig | null = null;
  root: THREE.Group;
  weapon: WeaponMesh | null = null; weapon2: WeaponMesh | null = null;
  state: EState = 'idle'; stateT = 0;
  home = new THREE.Vector3();
  wanderT = 0; wanderTarget = new THREE.Vector3();
  atkDef: EnemyAttack | null = null; atkT = 0; atkHit = false; atkFired = false; atkSwing = -1;
  cds: Record<string, number> = {};
  atk = 10; defense = 0;
  speed = 4;
  hasToken = false;
  strafeDir = 1;
  lastPlayerAtk = -1;
  dodgeDir = new THREE.Vector3();
  brokenT = 0;
  hitFlinch = 0;
  deadT = 0;
  marker: THREE.Mesh;
  alertIcon: THREE.Sprite | null = null;
  removed = false;
  leashR = 45;
  campId = '';
  tags: string[] = [];
  xpMul = 1;
  miniboss = false;
  constructor(public game: Game, def: EnemyDef, level: number, pos: THREE.Vector3, opts: { miniboss?: boolean; scaleMul?: number } = {}) {
    super();
    this.def = def; this.name = def.name; this.level = level;
    this.miniboss = !!opts.miniboss;
    const ng = 1 + game.data.ngPlus * 0.6;
    const lv = (level - 1);
    const mb = this.miniboss ? 3.2 : 1;
    this.maxHp = this.hp = Math.round(def.hp * (1 + lv * 0.18) * ng * mb);
    this.atk = def.atk * (1 + lv * 0.11) * ng * (this.miniboss ? 1.25 : 1);
    this.defense = def.def + lv * 1.2;
    this.maxPosture = def.posture * (1 + lv * 0.06) * (this.miniboss ? 2 : 1);
    this.speed = def.speed;
    const sc = def.scale * (opts.scaleMul ?? 1) * (this.miniboss ? 1.35 : 1);
    this.radius = (def.model === 'quad' ? 0.6 : 0.42) * sc;
    this.height = 1.8 * sc * (def.model === 'quad' ? 0.6 : 1);
    if (this.miniboss) this.name = def.name + ' Ancestral';
    this.pos.copy(pos); this.home.copy(pos);
    this.facing = Math.random() * Math.PI * 2;
    if (def.model === 'human') {
      this.human = buildHumanoid(def.human ?? {}, sc);
      this.root = this.human.root;
      if (def.weapon) {
        this.weapon = buildWeapon(def.weapon, { color: def.wColor, glowColor: def.wGlow });
        this.human.handR.add(this.weapon.group);
        if (def.weapon === 'bow') { this.weapon.group.removeFromParent(); this.human.handL.add(this.weapon.group); }
        if (def.weapon2) { this.weapon2 = buildWeapon(def.weapon2, { color: def.wColor, glowColor: def.wGlow }); this.human.handL.add(this.weapon2.group); }
      }
    } else {
      this.quad = buildQuad(def.quad!, sc);
      this.root = this.quad.root;
    }
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    // attack warning marker
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), glow(0xffd040, 1));
    this.marker.visible = false;
    this.root.add(this.marker);
    this.marker.position.y = (this.height / sc) + 0.5;
    game.engine.scene.add(this.root);
    this.root.position.copy(this.pos);
    if (def.elite) this.isEliteAura();
  }
  isEliteAura() {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 32), glow(0xff5040, 0.5));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
    this.root.add(ring);
  }
  get player() { return this.game.player; }
  setState(s: EState) { this.state = s; this.stateT = 0; }

  update(dt: number, t: number) {
    this.updateStatus(dt);
    if (this.slow > 0) dt *= 0.65;
    this.stateT += dt;
    for (const k in this.cds) this.cds[k] -= dt;
    this.hitFlinch -= dt;
    const p = this.player;
    const toP = _v.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z);
    const dist = toP.length();
    const angToP = Math.atan2(toP.x, toP.z);
    // posture regen
    this.postureRegenDelay -= dt;
    if (this.postureRegenDelay <= 0 && this.state !== 'broken') this.posture = Math.max(0, this.posture - this.maxPosture * 0.12 * dt);
    if (this.dead) { this.updateDead(dt, t); return; }
    const pAlive = !p.dead && !p.cutscene;
    switch (this.state) {
      case 'idle': {
        this.wanderT -= dt;
        if (this.wanderT <= 0) { this.wanderT = 3 + Math.random() * 4; const a = Math.random() * 6.28; this.wanderTarget.set(this.home.x + Math.cos(a) * 6, 0, this.home.z + Math.sin(a) * 6); }
        const w = this.wanderTarget.clone().sub(this.pos).setY(0);
        if (w.length() > 1) this.moveToward(w.normalize(), this.speed * 0.3, dt); else this.brake(dt);
        if (pAlive && dist < 16 * (this.game.player.mounted ? 0.8 : 1)) { this.setState('alert'); audio.play('ui', 0.3, 0.5); }
        break;
      }
      case 'alert':
        this.brake(dt); this.facing = dampAngle(this.facing, angToP, 8, dt);
        if (this.stateT > 0.45) this.setState('chase');
        break;
      case 'return': {
        const w = this.home.clone().sub(this.pos).setY(0);
        this.moveToward(w.normalize(), this.speed, dt);
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.2 * dt);
        if (this.pos.distanceTo(this.home) < 2) this.setState('idle');
        break;
      }
      case 'chase': case 'strafe': {
        if (!pAlive || this.pos.distanceTo(this.home) > this.leashR) { this.releaseToken(); this.setState('return'); break; }
        this.facing = dampAngle(this.facing, angToP, 7, dt);
        const keep = this.def.ai.keepDist ?? 0;
        const atk = this.pickAttack(dist);
        if (atk && (this.hasToken || this.acquireToken() || keep > 0 || atk.kind === 'projectile')) { this.startAttack(atk); break; }
        // movement
        const desired = keep > 0 ? keep : (this.hasToken ? 1.6 : 4.2);
        const dirN = toP.clone().normalize();
        if (dist > desired + 1) this.moveToward(dirN, this.speed * (dist > 10 ? 1 : 0.75), dt);
        else if (dist < desired - 1.5) this.moveToward(dirN.clone().negate(), this.speed * 0.6, dt);
        else {
          if (this.stateT > 2 + Math.random() * 2) { this.strafeDir *= -1; this.stateT = 0; }
          const side = new THREE.Vector3(dirN.z * this.strafeDir, 0, -dirN.x * this.strafeDir);
          this.moveToward(side, this.speed * 0.4, dt, false);
        }
        this.reactToPlayer(dist);
        break;
      }
      case 'attack': this.updateAttack(dt, dist, angToP); break;
      case 'block':
        this.brake(dt); this.facing = dampAngle(this.facing, angToP, 10, dt);
        if (this.stateT > 0.9) this.setState('chase');
        break;
      case 'dodge':
        this.vel.x = this.dodgeDir.x * 9 * (1 - this.stateT / 0.4); this.vel.z = this.dodgeDir.z * 9 * (1 - this.stateT / 0.4);
        if (this.stateT > 0.4) this.setState('chase');
        break;
      case 'stagger': this.brake(dt, 6); if (this.stateT > 0.5) this.setState('chase'); break;
      case 'air': if (this.grounded && this.stateT > 0.2) this.setState('stagger'); break;
      case 'broken':
        this.brake(dt);
        this.brokenT -= dt;
        if (this.brokenT <= 0) { this.posture = 0; this.setState('chase'); }
        break;
    }
    this.integrate(dt);
    this.animate(dt, t);
  }
  private moveToward(dir: THREE.Vector3, speed: number, dt: number, face = true) {
    this.vel.x = damp(this.vel.x, dir.x * speed, 8, dt); this.vel.z = damp(this.vel.z, dir.z * speed, 8, dt);
    if (face) this.facing = dampAngle(this.facing, Math.atan2(dir.x, dir.z), 8, dt);
  }
  private brake(dt: number, k = 10) { this.vel.x = damp(this.vel.x, 0, k, dt); this.vel.z = damp(this.vel.z, 0, k, dt); }
  private integrate(dt: number) {
    const env = this.game.env;
    this.vel.y -= (this.state === 'air' ? 14 : 24) * dt;
    this.pos.addScaledVector(this.vel, dt);
    env.colliders.resolve(this.pos, this.radius, this.height);
    // keep enemies apart
    for (const o of this.game.enemies) {
      if (o === this || o.dead) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z; const d2 = dx * dx + dz * dz, rr = this.radius + o.radius;
      if (d2 < rr * rr && d2 > 1e-5) { const d = Math.sqrt(d2); this.pos.x += dx / d * (rr - d) * 0.5; this.pos.z += dz / d * (rr - d) * 0.5; }
    }
    const pl = this.player;
    if (!pl.dead) { const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z; const d2 = dx * dx + dz * dz, rr = this.radius + pl.radius; if (d2 < rr * rr && d2 > 1e-5) { const d = Math.sqrt(d2); this.pos.x += dx / d * (rr - d); this.pos.z += dz / d * (rr - d); } }
    const gh = env.ground(this.pos.x, this.pos.z, this.pos.y);
    const wl = env.water(this.pos.x, this.pos.z);
    if (wl - gh > 1.5 && this.state !== 'dead') { // avoid deep water: push back home
      this.pos.x -= this.vel.x * dt * 2; this.pos.z -= this.vel.z * dt * 2;
    }
    if (this.pos.y <= gh) { this.pos.y = gh; this.vel.y = Math.max(0, this.vel.y); this.grounded = true; } else this.grounded = this.pos.y - gh < 0.05;
    if (this.grounded && this.state !== 'air') this.pos.y = gh;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
  }
  private acquireToken() {
    const holders = this.game.enemies.filter((e) => e.hasToken && !e.dead).length;
    if (holders < (this.game.dungeon ? 3 : 2)) { this.hasToken = true; return true; }
    return false;
  }
  releaseToken() { this.hasToken = false; }
  private pickAttack(dist: number) {
    if (this.hitFlinch > 0) return null;
    const ok = this.def.attacks.filter((a) => (this.cds[a.id] ?? 0) <= 0 && dist <= a.range + (a.kind === 'melee' || a.kind === 'bite' ? this.radius : 0) && dist >= (a.minRange ?? 0));
    if (!ok.length) return null;
    if (Math.random() > this.def.ai.aggro * 0.05 + (this.hasToken ? 0.04 : 0.01) && ok.every((a) => a.kind !== 'projectile')) return null;
    return ok[Math.floor(Math.random() * ok.length)];
  }
  private reactToPlayer(dist: number) {
    const p = this.player;
    const serial = (p as any).atkSerial ?? 0;
    if (p.state === 'attack' && serial !== this.lastPlayerAtk && dist < 4.5) {
      this.lastPlayerAtk = serial;
      const facingMe = Math.abs(angleDiff(p.facing, Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z))) < 1.0;
      if (!facingMe) return;
      const r = Math.random();
      if (r < this.def.ai.block) { this.setState('block'); }
      else if (r < this.def.ai.block + this.def.ai.dodge * 0.6) {
        const away = new THREE.Vector3(this.pos.x - p.pos.x, 0, this.pos.z - p.pos.z).normalize();
        const side = new THREE.Vector3(away.z, 0, -away.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
        this.dodgeDir.copy(away).add(side).normalize();
        this.setState('dodge'); this.invuln = 0.3; audio.play('dodge', 0.5);
      }
    }
  }
  startAttack(a: EnemyAttack) {
    this.atkDef = a; this.atkT = 0; this.atkHit = false; this.atkFired = false; this.atkSwing = -1;
    this.cds[a.id] = a.cd * (0.8 + Math.random() * 0.4);
    this.setState('attack');
    this.marker.visible = true;
    (this.marker.material as THREE.MeshBasicMaterial).color.setHex(a.unblockable ? 0xff3020 : 0xffd040);
    if (a.unblockable) audio.play('charge', 0.4, 0.6);
  }
  private updateAttack(dt: number, dist: number, angToP: number) {
    const a = this.atkDef!;
    this.atkT += dt;
    const t = this.atkT;
    const W = a.windup, A = a.active;
    const p = this.player;
    if (t < W * 0.85) this.facing = dampAngle(this.facing, angToP, a.kind === 'charge' ? 4 : 9, dt);
    this.brake(dt, 8);
    // telegraph marker pulsing
    this.marker.scale.setScalar(t < W ? 0.6 + Math.sin(t * 25) * 0.3 + t / W : 0.01);
    if (t >= W) this.marker.visible = false;
    if (a.unblockable && t < W && Math.random() < 0.3) this.game.vfx.emit(this.weaponTip(), 1, 0xff3020, { speed: 0.5, life: 0.3, size: 0.3, grav: -1 });
    const fwd = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    switch (a.kind) {
      case 'melee': case 'bite': {
        if (t >= W && t < W + A) {
          const lunge = (a.lunge ?? 1) * Math.min(1, Math.max(0, dist - this.radius - 0.8) / Math.max(0.1, a.lunge ?? 1));
          this.pos.addScaledVector(fwd, lunge * dt / A);
          const nSw = a.swings?.length ?? 1;
          const idx = Math.min(nSw - 1, Math.floor((t - W) / A * nSw));
          if (idx !== this.atkSwing) { this.atkSwing = idx; this.atkHit = false; audio.play(a.heavy ? 'swingHeavy' : 'swing', 0.6, 0.9); if (a.swings && this.weapon) this.slashFx(a.swings[idx], a); }
          if (!this.atkHit) this.tryHitPlayer(a, a.range, a.arc ?? 1.8);
        }
        break;
      }
      case 'leap': case 'charge': {
        if (t >= W && t < W + A) {
          const sp = a.kind === 'leap' ? Math.min(14, dist / A * 1.1) : 16;
          this.vel.x = fwd.x * sp; this.vel.z = fwd.z * sp;
          if (a.kind === 'leap' && t - dt < W) { this.vel.y = 6; this.grounded = false; }
          if (!this.atkHit) this.tryHitPlayer(a, 1.6, 2.5);
          if (a.kind === 'charge' && Math.random() < 0.5) this.game.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 2, 0xc8a870, { speed: 2, life: 0.4, size: 0.5, grav: 0 });
        }
        break;
      }
      case 'projectile': {
        if (t >= W && !this.atkFired) {
          this.atkFired = true;
          const pr = a.proj!;
          const n = pr.count ?? 1;
          const origin = this.def.weapon === 'staff' ? this.weaponTip() : this.center().addScaledVector(fwd, 0.6);
          const target = p.center();
          const flight = origin.distanceTo(target) / pr.speed;
          target.addScaledVector(p.vel, flight * 0.5);
          target.y += (pr.grav ?? 0) * flight * flight * 0.5;
          const base = target.sub(origin).normalize();
          for (let i = 0; i < n; i++) {
            const ang = (i - (n - 1) / 2) * (pr.spread ?? 0);
            const dir = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
            this.game.combat.spawnProjectile({ pos: origin.clone(), vel: dir.multiplyScalar(pr.speed), team: 'enemy', color: pr.color, size: pr.size ?? 0.25, shape: pr.shape ?? 'orb', grav: pr.grav, homing: pr.homing ? p : null, life: 3, radius: 0.4, hit: { dmg: this.atk * a.dmg, posture: 10, knock: 1, source: this, element: a.element ?? null } });
          }
          audio.play(pr.shape === 'arrow' ? 'swing' : 'magic', 0.6, pr.shape === 'arrow' ? 1.8 : 1);
        }
        break;
      }
      case 'aoe': {
        if (!this.atkFired && t > 0.05) {
          this.atkFired = true;
          const at = (this.def.ai.keepDist ? p.pos.clone() : this.pos.clone().addScaledVector(fwd, 1.8));
          const r = a.aoeR ?? 3;
          const el = a.element;
          const color = el ? elementColor(el) : 0xff5030;
          this.game.combat.telegraph({
            shape: 'circle', pos: at, r, delay: W, team: 'enemy', onTrigger: (targets) => {
              this.game.vfx.shockwave(at.clone().setY(this.game.env.ground(at.x, at.z, at.y + 2) + 0.2), r, color, 0.45);
              this.game.vfx.emit(at, 30, color, { speed: 7, up: 4, life: 0.6, size: 0.35 });
              if (this.def.ai.keepDist) this.game.vfx.pillar(at, 6, r * 0.7, color, 0.5);
              audio.play('slam', 0.6);
              this.game.combat.shake(0.4 * (1 / Math.max(1, at.distanceTo(p.pos) / 8)));
              for (const tg of targets) this.game.combat.applyHit(tg, { dmg: this.atk * a.dmg, posture: 20, knock: a.knock ?? 3, dir: tg.pos.clone().sub(at).setY(0).normalize(), source: this, unblockable: a.unblockable, heavy: true, element: el ?? null });
            },
          });
        }
        break;
      }
    }
    if (t >= W + A + a.recover) { this.setState(this.hasToken && Math.random() < 0.5 ? 'strafe' : 'chase'); this.atkDef = null; if (Math.random() < 0.4) this.releaseToken(); }
  }
  private slashFx(sw: Swing, a: EnemyAttack) {
    const f = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    const rw = new THREE.Vector3(-Math.cos(this.facing), 0, Math.sin(this.facing));
    const r = rw.multiplyScalar(Math.cos(sw.tilt)).add(new THREE.Vector3(0, Math.sin(sw.tilt), 0));
    const s = this.root.scale.x;
    this.game.vfx.slash(this.pos.clone().add(new THREE.Vector3(0, sw.h * s, 0)), f, r, sw.a0, sw.a1, 0.5 * s, (0.6 + (this.weapon?.length ?? 1)) * s, a.unblockable ? 0xff5030 : (this.def.wGlow ?? 0xffe0c0), 0.25);
  }
  private tryHitPlayer(a: EnemyAttack, range: number, arc: number) {
    const p = this.player;
    if (p.dead) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) - p.radius - this.radius * 0.5;
    if (d > range * Math.max(1, this.root.scale.x * 0.8)) return;
    if (Math.abs(p.pos.y - this.pos.y) > 2.5 * this.root.scale.x) return;
    const ang = Math.abs(angleDiff(this.facing, Math.atan2(dx, dz)));
    if (ang > arc / 2 + 0.2 && d > 0.5) return;
    this.atkHit = true;
    const r = this.game.combat.applyHit(p, { dmg: this.atk * a.dmg, posture: a.posture ?? 10, knock: a.knock ?? 1, dir: new THREE.Vector3(dx, 0, dz).normalize(), source: this, unblockable: a.unblockable, heavy: a.heavy, element: a.element ?? null });
    void r;
  }
  weaponTip() {
    if (this.weapon) { this.weapon.group.updateWorldMatrix(true, false); return new THREE.Vector3(0, 0, this.weapon.length).applyMatrix4(this.weapon.group.matrixWorld); }
    return this.center();
  }
  onParried(_by: Actor) {
    this.posture += this.maxPosture * 0.45;
    this.postureRegenDelay = 2.5;
    if (this.posture >= this.maxPosture) this.breakPosture();
    else { this.setState('stagger'); this.stateT = -0.5; }
    this.atkDef = null; this.marker.visible = false;
  }
  breakPosture() {
    this.posture = this.maxPosture; this.brokenT = 3.2; this.setState('broken'); this.atkDef = null; this.marker.visible = false;
    this.game.data.count('postureBreaks');
  }
  takeHit(h: HitInfo): HitResult {
    if (this.dead) return 'immune';
    if (this.invuln > 0 || this.state === 'dodge') return 'dodged';
    if (this.state === 'return') this.setState('chase');
    if (this.state === 'idle' || this.state === 'alert') this.setState('chase');
    const src = h.source;
    const facingSrc = src ? Math.abs(angleDiff(this.facing, Math.atan2(src.pos.x - this.pos.x, src.pos.z - this.pos.z))) < 1.2 : false;
    if (this.state === 'block' && facingSrc && !h.skill) {
      this.posture += h.posture * 0.9 + 5; this.postureRegenDelay = 1.5;
      if (this.posture >= this.maxPosture) { this.breakPosture(); return 'broken'; }
      if (Math.random() < this.def.ai.counter) { const atk = this.def.attacks.find((a) => a.kind === 'melee' || a.kind === 'bite'); if (atk) { this.startAttack({ ...atk, windup: atk.windup * 0.55 }); } }
      return 'blocked';
    }
    let dmg = h.dmg * (100 / (100 + this.defense * 2));
    if (this.state === 'broken') { dmg *= 1.6; h.crit = true; }
    if (h.weakpoint) dmg *= 1.5;
    h.dmg = dmg;
    this.hp -= dmg;
    this.flash = 1;
    this.posture += h.posture * (this.state === 'broken' ? 0 : 1);
    this.postureRegenDelay = 2;
    if (h.element === 'flame') { this.burn = 3; this.burnDps = dmg * 0.12; }
    if (h.element === 'frost') this.slow = 3;
    if (this.hp <= 0) { this.die(h); return 'killed'; }
    if (this.posture >= this.maxPosture && this.state !== 'broken') { this.breakPosture(); return 'broken'; }
    const armored = this.def.ai.armor && this.state === 'attack' && !h.heavy;
    if (h.launch && !this.def.elite && !this.miniboss) { this.vel.y = 9; this.grounded = false; this.setState('air'); this.atkDef = null; this.marker.visible = false; }
    else if (this.state === 'air') { this.vel.y = Math.max(this.vel.y, 2.2); }
    else if (!armored && this.state !== 'broken') {
      this.hitFlinch = 0.35;
      const kb = h.knock * (this.def.elite || this.miniboss ? 0.3 : 1);
      this.vel.addScaledVector(h.dir, kb * 2.5);
      if (this.state === 'attack' && !this.def.elite && !this.miniboss) { this.atkDef = null; this.marker.visible = false; this.setState('stagger'); }
      else if (this.state !== 'attack') this.setState('stagger');
    }
    return 'hit';
  }
  onDotDeath() { if (this.dead) return; this.die({ dmg: 1, posture: 0, knock: 0, dir: new THREE.Vector3(), source: this.player }); events.emit('actorKilled', this, this.player); }
  die(h: HitInfo) {
    if (this.dead) return;
    this.dead = true; this.hp = 0; this.setState('dead'); this.releaseToken(); this.marker.visible = false;
    this.vel.addScaledVector(h.dir, 3); this.vel.y = 3;
    audio.play('enemyDie', 0.7);
  }
  private updateDead(dt: number, t: number) {
    this.deadT += dt;
    this.brake(dt, 3);
    this.integrate(dt);
    this.animate(dt, t);
    if (this.deadT > 1.6) {
      const k = (this.deadT - 1.6) / 0.8;
      this.root.position.y = this.pos.y - k * 1.2;
      if (Math.random() < 0.5) this.game.vfx.emit(this.center(), 2, 0x9fe8ff, { speed: 1, up: 2, life: 0.8, size: 0.3, grav: -2 });
      if (k >= 1) this.removed = true;
    }
  }
  animate(dt: number, t: number) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.quad) {
      const st = this.dead ? 'dead' : this.state === 'attack' ? 'attack' : this.state === 'stagger' || this.state === 'broken' ? 'stagger' : !this.grounded ? 'air' : hs > 0.3 ? 'move' : 'idle';
      const a = this.atkDef;
      this.quad.update(dt, hs, t, st as any, a ? clamp((this.atkT - a.windup * 0.6) / (a.active + a.windup * 0.4), 0, 1) : 0);
      return;
    }
    const rig = this.human!;
    let ls: LocoState = hs > 0.4 ? 'move' : 'idle';
    if (this.dead) ls = 'dead';
    else if (this.state === 'stagger') ls = 'stagger';
    else if (this.state === 'broken') ls = 'broken';
    else if (this.state === 'block') ls = 'block';
    else if (this.state === 'air' || !this.grounded) ls = 'air';
    else if (this.state === 'dodge') ls = 'move';
    rig.armR.active = false; rig.armL.active = false; rig.twist = 0; rig.lean = 0;
    const a = this.atkDef;
    const wk = this.def.weapon;
    if (this.state === 'attack' && a) {
      if (a.kind === 'projectile' || (a.kind === 'aoe' && this.def.ai.keepDist)) {
        if (wk === 'bow') { rig.armL.active = true; rig.armL.pos.set(0.05, 1.45, 0.6); rig.armL.blade.set(0, 1, 0); rig.armR.active = true; rig.armR.pos.set(0.0, 1.45, this.atkT < a.windup ? 0.6 - 0.45 * (this.atkT / a.windup) : 0.5); rig.armR.blade.set(0, 0, 1); }
        else { ls = 'cast'; rig.armR.active = true; rig.armR.pos.set(-0.15, 1.5 + Math.min(1, this.atkT / a.windup) * 0.3, 0.45); rig.armR.blade.set(0, 1, 0.3).normalize(); }
      } else {
        const sws = a.swings ?? [{ a0: 1.8, a1: -1.4, tilt: 0.3, h: 1.3, hand: 'R' as const }];
        const W = a.windup, A = a.active;
        const nSw = sws.length;
        let idx = 0, pr = 0;
        if (this.atkT >= W) { const k = Math.min(nSw - 0.001, (this.atkT - W) / A * nSw); idx = Math.floor(k); pr = Math.min(1, k - idx); if (this.atkT > W + A) pr = 1; }
        const sw = sws[idx];
        const ang = this.atkT < W ? sw.a0 + 0.3 * Math.sign(sw.a0 || 1) * (this.atkT / W) : sw.a0 + (sw.a1 - sw.a0) * (1 - Math.pow(1 - pr, 2));
        swingPoint(sw, ang, rig.armR.pos, rig.armR.blade);
        rig.armR.active = this.atkT < W + A + a.recover * 0.6;
        if (wk === 'great' || wk === 'greataxe' || wk === 'spear' || wk === 'scythe' || wk === 'long' && a.heavy) { rig.armL.active = rig.armR.active; rig.armL.pos.copy(rig.armR.pos).addScaledVector(rig.armR.blade, -0.15); rig.armL.blade.copy(rig.armR.blade); }
        if (wk === 'dual') { rig.armL.active = rig.armR.active; rig.armL.pos.set(-rig.armR.pos.x, rig.armR.pos.y, rig.armR.pos.z); rig.armL.blade.set(-rig.armR.blade.x, rig.armR.blade.y, rig.armR.blade.z); }
        rig.twist = -Math.sin(ang) * Math.cos(sw.tilt) * 0.5;
        if (this.atkT < W) ls = 'block';
      }
    } else if (this.state === 'block') {
      rig.armR.active = true; rig.armR.pos.set(0.02, 1.35, 0.38); rig.armR.blade.set(1, 0.35, 0.15).normalize();
    } else if (!this.dead && this.state !== 'stagger' && this.state !== 'broken' && wk && wk !== 'bow' && wk !== 'staff' && wk !== 'claw') {
      rig.armR.active = true; rig.armR.pos.set(-0.28, 0.98, 0.3); rig.armR.blade.set(-0.1, -0.2, 1).normalize();
      if (wk === 'great' || wk === 'greataxe') { rig.armR.pos.set(-0.22, 1.25, 0.22); rig.armR.blade.set(0.15, 0.65, -0.75).normalize(); }
    }
    rig.pose(dt, ls, hs, t + this.id, this.vel.y);
    rig.apply(dt, 16, hs, t);
    // hit flash: scale pulse
    const s = rig.scale * (1 + this.flash * 0.04);
    rig.root.scale.setScalar(s);
  }
  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  }
}
