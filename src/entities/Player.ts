import * as THREE from 'three';
import type { Game } from '../game/Game';
import { Actor, HitInfo, HitResult } from '../combat/Combat';
import { HumanoidRig, LocoState } from './Rig';
import { buildHumanoid, buildWeapon, buildQuad, WeaponMesh } from './Models';
import { STYLES, AttackDef, Swing, WeaponStyle } from '../combat/Moves';
import { Trail } from '../combat/VFX';
import { audio } from '../audio/Audio';
import { clamp, damp, dampAngle, angleDiff } from '../core/math';
import { ACTIVE_SKILLS } from '../data/skills';
import { ELEMENT_COLORS, RARITY_COLORS, STACKS } from '../data/items';
import { events } from '../core/Events';
import { QuadRig } from './Rig';
import { getLook, lookSpec, TRAILS, AURAS } from '../data/skins';
import { textSprite } from '../net/RemotePlayer';

type PState = 'move' | 'attack' | 'dodge' | 'block' | 'stagger' | 'dead' | 'climb' | 'swim' | 'skill' | 'charge' | 'knock' | 'cutscene';
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Player extends Actor {
  rig: HumanoidRig;
  state: PState = 'move';
  stateT = 0;
  stamina = 100; maxStamina = 100; staminaDelay = 0;
  energy = 0;
  style: WeaponStyle = STYLES.katana;
  weaponMesh: WeaponMesh | null = null; weaponMesh2: WeaponMesh | null = null;
  trail: Trail; trail2: Trail;
  drawn = false; drawTimer = 0;
  // attack
  atk: AttackDef | null = null; atkT = 0; atkTotal = 0; atkSwingIdx = -1; comboIdx = 0; comboTimer = 0; queued: 'light' | 'heavy' | null = null; airCombo = 0; atkFacing = 0; atkSlammed = false; atkWave = false; lungeDone = 0;
  atkKind: 'combo' | 'heavy' | 'charged' | 'air' | 'plunge' | 'finisher' | 'sprint' | 'counter' = 'combo';
  chargeT = 0; chargeLvl = 0;
  // defense
  blockT = 0; counterWindow = 0; dodgeT = 0; dodgeDir = new THREE.Vector3(); perfectWindow = 0; nextCrit = false;
  bastionT = 0; shieldHp = 0; shieldT = 0; secondChanceCd = 0;
  // skills
  cooldowns: Record<string, number> = {};
  skillId = ''; skillT = 0; skillData: any = {};
  // movement
  sprinting = false; jumpBuffered = 0; coyote = 0; lastSafe = new THREE.Vector3(); stepT = 0; wasGrounded = true; fallStart = 0;
  mounted = false; mount: QuadRig | null = null; mountSpeed = 0;
  buffs = { fury: 0, iron: 0, vigor: 0, regen: 0, regenRate: 0 };
  hitCount = 0;
  lockTarget: Actor | null = null;
  cutscene = false;
  swimming = false; underwater = 0;
  constructor(public game: Game) {
    super();
    this.team = 'player';
    this.name = game.data.name;
    this.rig = buildHumanoid(lookSpec(getLook(game.data)));
    this.rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    game.engine.scene.add(this.rig.root);
    this.trail = new Trail(game.engine.scene, 0x9fe8ff);
    this.trail2 = new Trail(game.engine.scene, 0x9fe8ff);
    this.refreshEquipment();
    events.on('equipChanged', () => this.refreshEquipment());
    events.on('lookChanged', () => this.applyLook());
  }
  lookKey = '';
  netLs: LocoState = 'idle'; netExtra = 0;
  auraT = 0;
  /** Rebuild the character model from the current cosmetic look. */
  applyLook() {
    const look = getLook(this.data);
    const key = JSON.stringify([look.outfit, look.hairStyle, look.hair]);
    if (key !== this.lookKey) {
      this.lookKey = key;
      const old = this.rig.root; const vis = old.visible;
      for (const wm of [this.weaponMesh, this.weaponMesh2]) if (wm) wm.group.removeFromParent();
      old.removeFromParent();
      this.rig = buildHumanoid(lookSpec(look));
      this.rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      this.rig.root.visible = vis;
      this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.facing;
      this.game.engine.scene.add(this.rig.root);
      this.attachWeapons();
    }
    this.refreshTrailColor();
  }
  refreshTrailColor() {
    const w = this.data.weapon();
    const gc = w?.enchant ? ELEMENT_COLORS[w.enchant] : w && w.rarity >= 2 ? parseInt(RARITY_COLORS[w.rarity].slice(1), 16) : undefined;
    const tr = TRAILS.find((t) => t.id === getLook(this.data).trail);
    const tc = tr && tr.color >= 0 ? tr.color : gc ?? 0x9fe8ff;
    this.trail.setColor(tc); this.trail2.setColor(tc);
  }
  emoteSp: THREE.Sprite | null = null; emoteT = 0;
  emote(sym: string) {
    if (this.emoteSp) this.emoteSp.removeFromParent();
    this.emoteSp = textSprite(sym, ''); this.emoteSp.scale.set(3.2, 0.8, 1); this.emoteSp.position.y = 3.0;
    this.rig.root.add(this.emoteSp); this.emoteT = 3.5;
  }
  private updateCosmetics(dt: number, t: number) {
    if (this.emoteSp) { this.emoteT -= dt; this.emoteSp.position.y = 3 + Math.sin(t * 4) * 0.08; if (this.emoteT <= 0) { this.emoteSp.removeFromParent(); this.emoteSp = null; } }
    const look = getLook(this.data);
    if (look.trail === 'rainbow') { const c = new THREE.Color().setHSL((t * 0.35) % 1, 0.9, 0.62).getHex(); this.trail.setColor(c); this.trail2.setColor(c); }
    if (look.aura === 'none' || !this.rig.root.visible) return;
    const au = AURAS.find((a) => a.id === look.aura); if (!au) return;
    this.auraT -= dt;
    if (this.auraT > 0) return;
    this.auraT = this.state === 'attack' || this.state === 'skill' ? 0.05 : 0.14;
    const p = this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9));
    const fall = look.aura === 'petals' || look.aura === 'frost';
    this.game.vfx.emit(p, 1, au.color, { speed: 0.4, up: fall ? -0.3 : 0.9, life: 1.1, size: look.aura === 'shadow' ? 0.5 : 0.18, grav: fall ? 0.6 : -0.6 });
    if (look.aura === 'divine' && Math.random() < 0.3) this.game.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 2.15, 0)), 1, au.color, { speed: 0.6, up: 0, life: 0.5, size: 0.14, grav: 0 });
  }
  get data() { return this.game.data; }
  refreshEquipment() {
    const w = this.data.weapon();
    const type = w?.type ?? 'katana';
    this.style = STYLES[type];
    for (const wm of [this.weaponMesh, this.weaponMesh2]) if (wm) wm.group.removeFromParent();
    const gc = w?.enchant ? ELEMENT_COLORS[w.enchant] : w && w.rarity >= 2 ? parseInt(RARITY_COLORS[w.rarity].slice(1), 16) : undefined;
    const col = w?.rarity === 5 ? 0x3a2a3a : w?.rarity === 4 ? 0xf0e0b0 : 0xdfe6ee;
    this.weaponMesh = buildWeapon(type, { glowColor: gc, model: w?.model ?? 0, color: col });
    this.weaponMesh2 = type === 'dual' ? buildWeapon('dual', { glowColor: gc, model: w?.model ?? 0, color: col }) : null;
    this.attachWeapons();
    this.refreshTrailColor();
    this.maxHp = this.data.maxHp(); this.maxStamina = this.data.maxStamina();
    if (this.hp > this.maxHp) this.hp = this.maxHp;
  }
  attachWeapons() {
    const a = this.weaponMesh!, b = this.weaponMesh2;
    if (this.drawn) {
      this.rig.handR.add(a.group); a.group.position.set(0, -0.02, 0); a.group.rotation.set(0, 0, 0);
      if (b) { this.rig.handL.add(b.group); b.group.position.set(0, -0.02, 0); b.group.rotation.set(0, 0, 0); }
    } else {
      this.rig.back.add(a.group); a.group.position.set(-0.12, 0.25, 0); a.group.rotation.set(2.4, 0, 0.5);
      if (b) { this.rig.back.add(b.group); b.group.position.set(0.12, 0.25, 0); b.group.rotation.set(2.4, 0, -0.5); }
    }
  }
  setDrawn(v: boolean) { if (this.drawn === v) return; this.drawn = v; this.attachWeapons(); if (v) audio.play('swing', 0.4, 1.6); }
  spawnAt(p: THREE.Vector3) { this.pos.copy(p); this.vel.set(0, 0, 0); this.lastSafe.copy(p); this.state = 'move'; this.dead = false; this.rig.root.position.copy(p); }
  resetVitals() { this.maxHp = this.data.maxHp(); this.maxStamina = this.data.maxStamina(); this.hp = this.maxHp; this.stamina = this.maxStamina; }
  useStamina(n: number) { if (this.stamina < n * 0.5) { events.emit('noStamina'); return false; } this.stamina = Math.max(0, this.stamina - n); this.staminaDelay = 0.8; return true; }
  setState(s: PState) { this.state = s; this.stateT = 0; }

  // ======================= UPDATE =======================
  update(dt: number, t: number) {
    const g = this.game, inp = g.input, env = g.env;
    this.updateStatus(dt);
    this.updateCosmetics(dt, t);
    this.stateT += dt;
    this.maxHp = this.data.maxHp(); this.maxStamina = this.data.maxStamina();
    // timers
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    this.comboTimer -= dt; this.counterWindow -= dt; this.perfectWindow -= dt; this.jumpBuffered -= dt; this.coyote -= dt;
    this.bastionT -= dt; this.shieldT -= dt; if (this.shieldT <= 0) this.shieldHp = 0; this.secondChanceCd -= dt;
    for (const k of ['fury', 'iron', 'vigor', 'regen'] as const) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    if (this.buffs.regen > 0) this.hp = Math.min(this.maxHp, this.hp + this.buffs.regenRate * dt);
    // stamina regen
    this.staminaDelay -= dt;
    const draining = this.sprinting || this.state === 'climb' || this.state === 'charge' || (this.state === 'swim' && this.sprinting);
    if (this.staminaDelay <= 0 && !draining && this.state !== 'block') this.stamina = Math.min(this.maxStamina, this.stamina + this.data.staminaRegen() * (this.buffs.vigor > 0 ? 1.6 : 1) * dt);
    if (this.state === 'block' && this.staminaDelay <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + this.data.staminaRegen() * 0.35 * dt);
    // draw timer
    if (this.drawn && this.state === 'move' && !g.inCombat) { this.drawTimer += dt; if (this.drawTimer > 5) this.setDrawn(false); } else this.drawTimer = 0;

    if (this.dead) { this.state = 'dead'; }
    if (this.cutscene || this.state === 'cutscene') { this.animate(dt, t, 'idle', 0); this.vel.set(0, 0, 0); this.integrate(dt, false); return; }
    const [mx, my] = inp.moveVector();
    const yaw = g.camYaw;
    const moveDir = _v.set(0, 0, 0);
    if (Math.abs(mx) + Math.abs(my) > 0.05) {
      // camera forward is -Z rotated by yaw
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      // camera right = (-fz, 0, fx)
      moveDir.set(fx * my - fz * mx, 0, fz * my + fx * mx);
    }
    const moveMag = Math.min(1, moveDir.length());
    if (moveMag > 0.01) moveDir.normalize();

    if (this.state !== 'dead') this.handleInput(dt, moveDir, moveMag);

    switch (this.state) {
      case 'move': this.updateMove(dt, moveDir, moveMag); break;
      case 'swim': this.updateSwim(dt, moveDir, moveMag); break;
      case 'climb': this.updateClimb(dt, moveDir, moveMag); break;
      case 'attack': this.updateAttack(dt, moveDir, moveMag); break;
      case 'charge': this.updateCharge(dt, moveDir, moveMag); break;
      case 'dodge': this.updateDodge(dt); break;
      case 'block': this.updateBlock(dt, moveDir, moveMag); break;
      case 'skill': this.updateSkill(dt, moveDir, moveMag); break;
      case 'stagger': case 'knock':
        this.vel.x = damp(this.vel.x, 0, 6, dt); this.vel.z = damp(this.vel.z, 0, 6, dt);
        if (this.stateT > (this.state === 'knock' ? 0.9 : 0.45)) this.setState('move');
        break;
      case 'dead':
        this.vel.x = damp(this.vel.x, 0, 4, dt); this.vel.z = damp(this.vel.z, 0, 4, dt);
        break;
    }
    const useGravity = this.state !== 'climb' && this.state !== 'swim' && !(this.state === 'skill' && this.skillData.noGrav);
    this.integrate(dt, useGravity);
    this.checkWater(env);
    // animation
    const hs = Math.hypot(this.vel.x, this.vel.z);
    let ls: LocoState = 'idle';
    let extra = 0;
    switch (this.state) {
      case 'move': ls = this.mounted ? 'mounted' : !this.grounded ? 'air' : hs > 0.4 ? 'move' : 'idle'; extra = this.vel.y; break;
      case 'swim': ls = 'swim'; break;
      case 'climb': ls = 'climb'; break;
      case 'dodge': ls = 'dodge'; extra = clamp(this.stateT / 0.42, 0, 1); break;
      case 'block': ls = 'block'; break;
      case 'stagger': ls = 'stagger'; break;
      case 'knock': ls = 'broken'; break;
      case 'dead': ls = 'dead'; break;
      case 'attack': case 'charge': case 'skill': ls = !this.grounded ? 'air' : hs > 1.5 ? 'move' : 'block'; break;
    }
    if (this.state === 'dodge' && this.skillData.dash) ls = 'move';
    this.netLs = ls; this.netExtra = extra;
    this.animate(dt, t, ls, extra);
    // footsteps
    if (this.grounded && hs > 1 && (this.state === 'move') && !this.mounted) {
      this.stepT -= dt * hs;
      if (this.stepT <= 0) { this.stepT = 2.2; audio.play('step', 0.6); if (hs > 6) this.game.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 2, 0xc8b89a, { speed: 1, up: 1, life: 0.4, size: 0.3, grav: 1 }); }
    }
    // trails
    const tipA = this.bladePoints(this.weaponMesh!);
    const trailOn = (this.state === 'attack' && this.atkT > this.atk!.windup * 0.8 && this.atkT < this.atk!.windup + this.atk!.active + 0.05) || (this.state === 'skill' && this.skillData.trail);
    this.trail.update(trailOn && this.drawn, tipA[0], tipA[1]);
    if (this.weaponMesh2) { const tb = this.bladePoints(this.weaponMesh2); this.trail2.update(trailOn && this.drawn, tb[0], tb[1]); } else this.trail2.update(false, tipA[0], tipA[1]);
    if (this.weaponMesh?.edge) ((this.weaponMesh.edge.material as THREE.MeshBasicMaterial).opacity = this.state === 'charge' ? 0.6 + Math.sin(t * 30) * 0.4 : 0.9);
    // mount follow
    if (this.mount) {
      if (this.mounted) {
        this.mount.root.position.copy(this.pos);
        this.mount.root.rotation.y = this.facing;
        this.mount.update(dt, hs, t, this.grounded ? 'move' : 'air');
      } else {
        this.mount.update(dt, 0, t, 'idle');
      }
    }
  }

  bladePoints(w: WeaponMesh): [THREE.Vector3, THREE.Vector3] {
    w.group.updateWorldMatrix(true, false);
    const a = new THREE.Vector3(0, 0, 0.25).applyMatrix4(w.group.matrixWorld);
    const b = new THREE.Vector3(0, 0, w.length).applyMatrix4(w.group.matrixWorld);
    return [a, b];
  }

  private handleInput(dt: number, moveDir: THREE.Vector3, mag: number) {
    const inp = this.game.input;
    const busy = this.state === 'stagger' || this.state === 'knock' || this.state === 'dead';
    if (busy) return;
    // potions & food
    if (inp.pressed('potion')) this.useConsumable(this.data.hasStack('potion') ? 'potion' : 'potion_big');
    if (inp.pressed('food')) this.useConsumable(this.data.hasStack('stew') ? 'stew' : 'honeybread');
    // mount
    if (inp.pressed('mount') && !this.game.dungeon) this.toggleMount();
    if (this.state === 'swim' || this.state === 'climb') {
      return;
    }
    if (this.mounted) {
      if (inp.pressed('light') || inp.pressed('heavy') || inp.pressed('dodge') || inp.pressed('block')) { this.dismount(); }
      else return;
    }
    // skills
    const slots = ['skill1', 'skill2', 'skill3'];
    for (let i = 0; i < 3; i++) if (inp.pressed(slots[i])) this.tryCastSkill(this.data.equippedSkills[i], i === 2);
    // dodge
    if (inp.pressed('dodge') && (this.state === 'move' || this.state === 'block' || this.state === 'charge' || (this.state === 'attack' && this.canCancel()))) {
      if (this.useStamina(18)) this.startDodge(mag > 0.1 ? moveDir : this.forward(_v2).multiplyScalar(-1));
      return;
    }
    // block
    if (inp.pressed('block') && (this.state === 'move' || (this.state === 'attack' && this.canCancel())) && this.grounded) {
      this.setState('block'); this.blockT = 0; this.setDrawn(true);
      return;
    }
    // dodge-cancel attack: a fast lunging slash out of the roll
    if (inp.pressed('light') && this.state === 'dodge' && this.stateT > 0.12 && this.grounded) {
      this.setDrawn(true); this.startAttack(this.style.sprint, 'sprint'); this.game.style.add(4, 'dodgeatk'); return;
    }
    // attacks
    if (inp.pressed('light')) {
      if (this.state === 'attack' && !this.canCancel(true)) { this.queued = 'light'; }
      else if (this.state === 'move' || this.state === 'attack' || this.state === 'block') this.lightAttack();
    }
    if (inp.pressed('heavy')) {
      if (this.state === 'attack' && !this.canCancel(true)) { this.queued = 'heavy'; }
      else if (this.state === 'move' || this.state === 'attack' || this.state === 'block') this.heavyPress();
    }
  }
  private canCancel(forCombo = false) {
    if (!this.atk) return true;
    const w = this.atk.windup / this.atkSpeed(), a = this.atk.active / this.atkSpeed();
    return forCombo ? this.atkT > w + a * 0.7 : this.atkT > w + a;
  }
  atkSpeed() { let s = this.style.speed; const w = this.data.weapon(); if (w?.perk === 'tempest') s *= 1.15; return s; }

  // ---------------- MOVEMENT ----------------
  private updateMove(dt: number, dir: THREE.Vector3, mag: number) {
    const inp = this.game.input;
    this.sprinting = (inp.held('dodge') && this.stateT > 0.15 && mag > 0.1 && this.stamina > 1) && !this.mounted;
    if (this.sprinting) { this.stamina -= 14 * dt; this.staminaDelay = 0.5; }
    let speed = this.mounted ? 17 : this.sprinting ? 9.5 : inp.held('walk') ? 2.4 : 6.2;
    speed *= this.style.moveMul;
    if (this.slow > 0) speed *= 0.6;
    const target = _v2.copy(dir).multiplyScalar(speed * mag);
    const acc = this.grounded ? (this.mounted ? 5 : 12) : 3;
    this.vel.x = damp(this.vel.x, target.x, acc, dt);
    this.vel.z = damp(this.vel.z, target.z, acc, dt);
    if (mag > 0.1) this.facing = dampAngle(this.facing, Math.atan2(dir.x, dir.z), this.mounted ? 6 : 14, dt);
    // jump
    if (inp.pressed('jump')) this.jumpBuffered = 0.15;
    if (this.jumpBuffered > 0 && (this.grounded || this.coyote > 0)) {
      this.vel.y = this.mounted ? 11 : 8.6; this.grounded = false; this.jumpBuffered = 0; this.coyote = 0; audio.play('jump');
    }
    // climb check
    if (!this.game.dungeon && mag > 0.5 && !this.mounted) {
      const ahead = _v3.copy(this.pos).addScaledVector(dir, 0.9);
      const t = this.game.terrain;
      const hAhead = t.getHeight(ahead.x, ahead.z);
      const n = t.getNormal(ahead.x, ahead.z);
      if (n.y < 0.62 && hAhead > this.pos.y + 0.9 && this.stamina > 10) { this.setState('climb'); this.vel.set(0, 0, 0); }
    }
  }
  private updateSwim(dt: number, dir: THREE.Vector3, mag: number) {
    const inp = this.game.input;
    this.sprinting = inp.held('dodge') && mag > 0.1 && this.stamina > 0;
    if (this.sprinting) { this.stamina -= 16 * dt; this.staminaDelay = 0.6; }
    else { this.stamina -= 3 * dt; this.staminaDelay = 0.4; }
    const speed = this.sprinting ? 6 : 3.3;
    this.vel.x = damp(this.vel.x, dir.x * speed * mag, 4, dt);
    this.vel.z = damp(this.vel.z, dir.z * speed * mag, 4, dt);
    if (mag > 0.1) this.facing = dampAngle(this.facing, Math.atan2(dir.x, dir.z), 6, dt);
    if (this.stamina <= 0) this.drown();
  }
  drown() {
    this.hp -= this.maxHp * 0.15;
    events.emit('toast', 'Você ficou sem vigor e foi arrastado para a margem.');
    this.spawnAt(this.lastSafe.clone().add(new THREE.Vector3(0, 0.5, 0)));
    this.stamina = this.maxStamina * 0.5;
    if (this.hp <= 0) { this.hp = 1; }
  }
  private updateClimb(dt: number, dir: THREE.Vector3, mag: number) {
    const t = this.game.terrain;
    const n = t.getNormal(this.pos.x, this.pos.z);
    this.stamina -= 9 * dt; this.staminaDelay = 0.6;
    const inward = _v2.set(-n.x, 0, -n.z).normalize();
    this.facing = dampAngle(this.facing, Math.atan2(inward.x, inward.z), 10, dt);
    const inp = this.game.input;
    // move: forward input climbs up the slope
    const up = mag > 0.1 ? Math.max(0, dir.dot(inward)) + 0.15 : 0;
    const side = mag > 0.1 ? dir.dot(_v3.set(inward.z, 0, -inward.x)) : 0;
    const speed = inp.held('dodge') && this.stamina > 15 ? 4.5 : 2.4;
    if (inp.held('dodge')) this.stamina -= 10 * dt;
    this.vel.set(inward.x * up * speed + inward.z * side * speed, 0, inward.z * up * speed - inward.x * side * speed);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.pos.y = t.getHeight(this.pos.x, this.pos.z) + 0.05;
    if (inp.pressed('jump')) { // climb leap
      if (this.useStamina(20)) { this.pos.addScaledVector(inward, 0.5); this.pos.y += 2.6; this.vel.set(0, 2, 0); }
    }
    const n2 = t.getNormal(this.pos.x, this.pos.z);
    if (n2.y > 0.72) { this.setState('move'); this.vel.set(inward.x * 3, 3, inward.z * 3); }
    if (this.stamina <= 0 || this.game.input.pressed('dodge') && mag < 0.1) { this.setState('move'); this.vel.set(-inward.x * 3, 0, -inward.z * 3); }
    this.vel.set(0, 0, 0);
  }
  private integrate(dt: number, gravity: boolean) {
    const env = this.game.env;
    if (this.state === 'climb') { this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.facing; return; }
    if (gravity) this.vel.y -= 24 * dt;
    if (this.state === 'swim') this.vel.y = 0;
    this.pos.addScaledVector(this.vel, dt);
    env.colliders.resolve(this.pos, this.mounted ? 0.7 : this.radius, this.height);
    // world bounds
    const lim = this.game.dungeon ? 1e9 : 990;
    this.pos.x = clamp(this.pos.x, -lim, lim); this.pos.z = clamp(this.pos.z, -lim, lim);
    const gh = env.ground(this.pos.x, this.pos.z, this.pos.y);
    const wasG = this.grounded;
    if (this.state !== 'swim') {
      if (this.pos.y <= gh + 0.02 && this.vel.y <= 0.1) {
        this.pos.y = gh; if (this.vel.y < 0) this.vel.y = 0; this.grounded = true;
      } else if (wasG && this.pos.y - gh < 0.5 && this.vel.y <= 0) { // stick to slopes
        this.pos.y = gh; this.vel.y = 0; this.grounded = true;
      } else this.grounded = false;
    }
    if (wasG && !this.grounded) this.coyote = 0.12;
    if (!wasG && this.grounded) {
      audio.play('land', 0.6);
      if (this.state === 'move') this.game.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 6, 0xc8b89a, { speed: 2, up: 0.5, life: 0.5, size: 0.4, grav: 1 });
    }
    // steep slope sliding (not climbable while not pressing)
    if (this.grounded && !this.game.dungeon && this.state === 'move') {
      const n = this.game.terrain.getNormal(this.pos.x, this.pos.z);
      if (n.y < 0.6) { this.vel.x += n.x * 20 * dt; this.vel.z += n.z * 20 * dt; }
      else if (this.stateT > 0.5 && this.pos.y > env.water(this.pos.x, this.pos.z) + 0.5) this.lastSafe.copy(this.pos);
    }
    if (this.game.dungeon && this.grounded) this.lastSafe.copy(this.pos);
    if (this.pos.y < -60) this.spawnAt(this.lastSafe);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.facing;
    if (this.mounted) this.rig.root.position.y += 1.15;
  }
  private checkWater(env: Game['env']) {
    const wl = env.water(this.pos.x, this.pos.z);
    const depth = wl - env.ground(this.pos.x, this.pos.z, this.pos.y);
    this.underwater = this.pos.y < wl - 1.6 ? 1 : 0;
    if (this.state !== 'swim' && depth > 1.35 && this.pos.y < wl - 0.9 && this.state !== 'dead') {
      if (this.mounted) this.dismount();
      this.setState('swim'); audio.play('splash'); this.game.vfx.emit(new THREE.Vector3(this.pos.x, wl, this.pos.z), 20, 0xd0f0ff, { speed: 4, up: 4, life: 0.6, size: 0.3 });
      this.setDrawn(false);
    }
    if (this.state === 'swim') {
      this.pos.y = wl - 1.25; this.grounded = false;
      this.rig.root.position.y = this.pos.y;
      if (depth < 1.2) { this.setState('move'); this.pos.y = env.ground(this.pos.x, this.pos.z, this.pos.y + 2); }
      if (Math.random() < 0.15 && Math.hypot(this.vel.x, this.vel.z) > 1) this.game.vfx.emit(new THREE.Vector3(this.pos.x, wl + 0.05, this.pos.z), 1, 0xe0f8ff, { speed: 1, up: 0.5, life: 0.5, size: 0.3, grav: 1 });
    }
  }
  toggleMount() {
    if (this.mounted) { this.dismount(); return; }
    if (this.game.inCombat) { events.emit('toast', 'Não é possível invocar a montaria em combate.'); return; }
    if (this.state !== 'move' || this.state as string === 'swim') return;
    if (!this.mount) {
      this.mount = buildQuad({ body: 0xe8eef8, belly: 0xc8d4e8, horns: 0x60e8ff, glowEyes: 0x60e8ff, mane: 0x60c8ff, kind: 'stag', len: 1.4, height: 1.05 }, 1.25);
      this.mount.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    }
    this.game.engine.scene.add(this.mount.root);
    this.mount.root.position.copy(this.pos);
    this.mounted = true; this.setDrawn(false);
    this.game.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 40, 0x60e8ff, { speed: 4, life: 0.8, size: 0.35 });
    audio.play('teleport', 0.6);
    events.emit('mounted');
  }
  dismount() {
    if (!this.mounted) return;
    this.mounted = false;
    if (this.mount) { this.game.vfx.emit(this.mount.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 30, 0x60e8ff, { speed: 3, life: 0.6 }); this.mount.root.removeFromParent(); }
  }

  // ---------------- COMBAT ----------------
  private faceTarget(snap = 0.6) {
    const tgt = this.lockTarget && !this.lockTarget.dead ? this.lockTarget : this.game.nearestEnemy(this.pos, 6, this.facing);
    const [mx, my] = this.game.input.moveVector();
    if (tgt) { this.facing = this.facing + angleDiff(this.facing, Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z)) * snap * 1.6; }
    else if (Math.abs(mx) + Math.abs(my) > 0.1) {
      const yaw = this.game.camYaw;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      this.facing = Math.atan2(fx * my - fz * mx, fz * my + fx * mx);
    }
    return tgt;
  }
  private lightAttack() {
    this.setDrawn(true);
    if (!this.grounded && this.state !== 'attack') {
      const fall = this.vel.y < -2 && (this.pos.y - this.game.env.ground(this.pos.x, this.pos.z, this.pos.y)) > 2.5;
      if (fall) { this.startAttack(this.style.plunge, 'plunge'); return; }
    }
    if (!this.grounded) {
      if (this.airCombo >= this.style.air.length) return;
      this.startAttack(this.style.air[this.airCombo++], 'air'); this.vel.y = Math.max(this.vel.y, 2.5); return;
    }
    if (this.counterWindow > 0) { this.counterWindow = 0; this.startAttack(this.style.counter, 'counter'); return; }
    if (this.sprinting && this.state === 'move') { this.startAttack(this.style.sprint, 'sprint'); return; }
    if (this.comboTimer <= 0 || this.comboIdx >= this.style.combo.length) this.comboIdx = 0;
    const a = this.style.combo[this.comboIdx];
    this.comboIdx++;
    this.startAttack(a, 'combo');
  }
  /** A posture-broken foe close enough to be executed, if any. */
  executeTarget(): Actor | null {
    if (!this.grounded || this.mounted) return null;
    let best: Actor | null = null, bd = 4.2;
    for (const e of this.game.combat.enemiesOf('player')) {
      if ((e as any).state !== 'broken') continue;
      const d = e.pos.distanceTo(this.pos) - e.radius;
      if (d < bd && Math.abs(e.pos.y - this.pos.y) < 3) { bd = d; best = e; }
    }
    return best;
  }
  private startExecution(e: Actor) {
    this.setDrawn(true);
    this.skillId = 'execute'; this.skillT = 0; this.skillData = { target: e, dur: 1.05, invuln: true, trail: true, done: false };
    this.setState('skill'); this.atk = null;
    const dir = new THREE.Vector3(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z); if (dir.lengthSq() < 0.01) dir.set(0, 0, 1); dir.normalize();
    this.pos.set(e.pos.x + dir.x * (e.radius + 1.3), this.pos.y, e.pos.z + dir.z * (e.radius + 1.3));
    this.facing = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
    this.game.combat.slowmo(0.3, 0.55);
    this.game.vfx.flash(e.center(), 2.5, 0xffffff, 0.2);
    audio.play('charge', 0.9, 1.6);
    this.game.data.count('executions');
  }
  private heavyPress() {
    this.setDrawn(true);
    const ex = this.state !== 'attack' || this.canCancel() ? this.executeTarget() : null;
    if (ex) { this.startExecution(ex); return; }
    if (!this.grounded) { this.startAttack(this.style.plunge, 'plunge'); return; }
    if (this.counterWindow > 0) { this.counterWindow = 0; this.startAttack(this.style.counter, 'counter'); return; }
    if (this.comboIdx >= this.style.combo.length && this.comboTimer > 0 && this.data.rank('b_finisher') > 0 && this.stamina > 5) {
      this.comboIdx = 0; this.useStamina(this.style.finisher.stamina); this.startAttack(this.style.finisher, 'finisher'); return;
    }
    this.setState('charge'); this.chargeT = 0; this.chargeLvl = 0; this.atk = null;
    this.faceTarget(0.5);
  }
  private updateCharge(dt: number, dir: THREE.Vector3, mag: number) {
    const inp = this.game.input;
    this.vel.x = damp(this.vel.x, dir.x * 1.5 * mag, 8, dt); this.vel.z = damp(this.vel.z, dir.z * 1.5 * mag, 8, dt);
    if (this.lockTarget) this.faceTarget(0.2);
    else if (mag > 0.1) this.facing = dampAngle(this.facing, Math.atan2(dir.x, dir.z), 6, dt);
    this.chargeT += dt;
    const lvl = this.chargeT > 1.7 ? 3 : this.chargeT > 1.1 ? 2 : this.chargeT > 0.55 ? 1 : 0;
    if (lvl > this.chargeLvl) {
      this.chargeLvl = lvl; audio.play('charge', 0.8, 1 + lvl * 0.25);
      this.game.vfx.shockwave(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 1.2 + lvl * 0.5, [0, 0x80e0ff, 0xffd070, 0xff7040][lvl], 0.35);
      this.game.vfx.emit(this.center(), 10 * lvl, [0, 0x80e0ff, 0xffd070, 0xff7040][lvl], { speed: 3, life: 0.5 });
    }
    if (this.chargeLvl > 0 && Math.random() < 0.5) {
      const p = this.bladePoints(this.weaponMesh!)[1];
      this.game.vfx.emit(p, 1, [0, 0x80e0ff, 0xffd070, 0xff7040][this.chargeLvl], { speed: 0.5, up: 1, life: 0.4, size: 0.25, grav: -1 });
    }
    this.stamina -= 6 * dt * (this.chargeLvl > 0 ? 1 : 0); this.staminaDelay = 0.5;
    if (!inp.held('heavy') || this.stamina <= 0) {
      if (this.chargeLvl === 0) { if (this.useStamina(this.style.heavy.stamina)) this.startAttack(this.style.heavy, 'heavy'); else this.setState('move'); }
      else { const a = this.style.charged[this.chargeLvl - 1]; this.stamina = Math.max(0, this.stamina - a.stamina * 0.5); this.startAttack(a, 'charged'); }
    }
  }
  atkSerial = 0;
  startAttack(a: AttackDef, kind: Player['atkKind']) {
    this.atkSerial++;
    this.atk = a; this.atkKind = kind; this.atkT = 0; this.atkSwingIdx = -1; this.queued = null; this.atkSlammed = false; this.atkWave = false; this.lungeDone = 0;
    const sp = this.atkSpeed();
    this.atkTotal = (a.windup + a.active + a.recover) / sp;
    this.setState('attack');
    const tgt = this.faceTarget(0.75);
    this.atkFacing = this.facing;
    (this as any).lungeLimit = tgt ? Math.max(0, this.pos.distanceTo(tgt.pos) - tgt.radius - this.radius - 0.8) : 99;
    if (kind === 'plunge') { this.vel.set(0, -28, 0); }
    if (kind === 'air') { this.vel.x *= 0.2; this.vel.z *= 0.2; }
  }
  private swingFrame(sw: Swing, a: number, outPos: THREE.Vector3, outBlade: THREE.Vector3, hand: 'R' | 'L', R = 0.52) {
    // character space: forward +Z, right -X, up +Y
    const ct = Math.cos(sw.tilt), st = Math.sin(sw.tilt);
    const rx = -ct, ry = st; // rotated right axis (x,y) (z=0)
    const ca = Math.cos(a), sa = Math.sin(a);
    outBlade.set(rx * sa, ry * sa, ca).normalize();
    const side = hand === 'R' ? -0.18 : 0.18;
    outPos.set(side * (1 - Math.abs(st)) * 0.5, sw.h, 0.05).addScaledVector(outBlade, R);
    return outPos;
  }
  private updateAttack(dt: number, dir: THREE.Vector3, mag: number) {
    const a = this.atk!;
    const sp = this.atkSpeed();
    const W = a.windup / sp, A = a.active / sp, Rc = a.recover / sp;
    this.atkT += dt;
    const t = this.atkT;
    const rig = this.rig;
    // swing progress
    const nSw = a.swings.length;
    let prog = 0, swIdx = 0;
    if (t < W) { prog = 0; swIdx = 0; }
    else if (t < W + A) { const k = (t - W) / A * nSw; swIdx = Math.min(nSw - 1, Math.floor(k)); prog = k - swIdx; }
    else { swIdx = nSw - 1; prog = 1; }
    const sw = a.swings[swIdx];
    const ease = (x: number) => 1 - Math.pow(1 - x, 2.2);
    const ang = t < W ? sw.a0 + (sw.a0 > 0 ? 0.25 : -0.25) * (t / W) : sw.a0 + (sw.a1 - sw.a0) * ease(prog);
    const posR = _v2, bladeR = _v3;
    const handFor = sw.hand === 'L' ? 'L' : 'R';
    this.swingFrame(sw, ang, posR, bladeR, handFor);
    const recover = t > W + A;
    const recK = recover ? clamp((t - W - A) / Rc, 0, 1) : 0;
    if (handFor === 'R' || sw.hand === 'both') {
      rig.armR.active = recK < 0.7; rig.armR.pos.copy(posR); rig.armR.blade.copy(bladeR);
    }
    if (sw.hand === 'L') { rig.armL.active = recK < 0.7; rig.armL.pos.copy(posR); rig.armL.blade.copy(bladeR); }
    if (sw.hand === 'both') { rig.armL.active = recK < 0.7; rig.armL.pos.copy(posR).addScaledVector(bladeR, -0.12).add(new THREE.Vector3(0.06, -0.02, 0)); rig.armL.blade.copy(bladeR); }
    // dual: other hand mirrors when single-handed swing
    if (this.style.type === 'dual' && nSw === 1 && sw.hand !== 'both') {
      const other = sw.hand === 'R' ? rig.armL : rig.armR;
      other.active = true; other.pos.set(sw.hand === 'R' ? 0.3 : -0.3, 1.0, 0.2); other.blade.set(0, -0.3, -1).normalize();
    }
    // body twist with swing
    rig.twist = recover ? rig.twist * 0.9 : -Math.sin(ang) * Math.cos(sw.tilt) * 0.5;
    rig.lean = a.slam && t > W ? 0.35 : 0.1;
    // spin
    if (a.spin && t >= W && t <= W + A) this.facing = this.atkFacing + a.spin * ((t - W) / A);
    // lunge
    if (t < W + A) {
      const total = a.lunge * (a.air ? 0.3 : 1);
      const target = Math.min(total * ease(clamp(t / (W + A), 0, 1)), (this as any).lungeLimit);
      const step = Math.max(0, target - this.lungeDone); this.lungeDone += step;
      const fwd = this.forward(new THREE.Vector3());
      if (!a.spin) { this.pos.addScaledVector(fwd, step); }
      else this.pos.addScaledVector(new THREE.Vector3(Math.sin(this.atkFacing), 0, Math.cos(this.atkFacing)), step);
    }
    this.vel.x = damp(this.vel.x, 0, 10, dt); this.vel.z = damp(this.vel.z, 0, 10, dt);
    if (a.air && t < W + A) this.vel.y = Math.max(this.vel.y, -1);
    // new swing -> new hit registry + sound + slash vfx
    if (t >= W && swIdx !== this.atkSwingIdx && t < W + A + 0.001) {
      this.atkSwingIdx = swIdx; this.hitIds.clear();
      audio.play(a.heavy ? 'swingHeavy' : 'swing', 0.8, this.style.type === 'great' ? 0.7 : this.style.type === 'dual' ? 1.3 : 1);
      this.spawnSlashVfx(sw, a);
      events.emit('localSwing', sw, A / nSw, a, this.data.attack() * a.dmg * this.game.style.dmgMul());
    }
    // active hit detection
    if (t >= W && t <= W + A + 0.03) this.meleeHits(a, ang);
    // plunge: wait to land
    if (this.atkKind === 'plunge') {
      if (!this.grounded) { this.atkT = Math.min(this.atkT, W + A * 0.5); }
      else if (!this.atkSlammed) { this.atkSlammed = true; this.doSlam(a); this.atkT = W + A; }
    } else if (a.slam && !this.atkSlammed && t >= W + A * 0.6) { this.atkSlammed = true; this.doSlam(a); }
    if (a.wave && !this.atkWave && t >= W + A * 0.5) { this.atkWave = true; this.fireWave(a.dmg * 0.8, a.heavy ? 1.3 : 1); }
    // perks: radiant finisher
    if (this.atkKind === 'combo' && this.comboIdx === this.style.combo.length && !this.atkWave && t >= W + A * 0.5 && this.data.weapon()?.perk === 'radiant') { this.atkWave = true; this.fireWave(1.2, 1, 0xfff0a0); }
    if (this.atkKind === 'charged' && !this.atkWave && t >= W + A * 0.5 && this.data.weapon()?.perk === 'frostnova') { this.atkWave = true; this.nova(this.pos, 6, 2.0, 0x80d8ff, 'frost'); }
    // queued input
    const cancelOK = t > W + A * 0.7;
    if (cancelOK && this.queued) {
      const q = this.queued; this.queued = null;
      if (q === 'light') { this.comboTimer = 0.6; this.lightAttack(); return; }
      if (q === 'heavy') { this.comboTimer = 0.6; this.heavyPress(); return; }
    }
    if (t >= W + A + Rc || (recover && mag > 0.3 && recK > 0.55)) {
      this.comboTimer = 0.55;
      this.setState('move'); this.atk = null; rig.armR.active = false; rig.armL.active = false; rig.twist = 0; rig.lean = 0;
      if (this.grounded) this.airCombo = 0;
    }
  }
  private spawnSlashVfx(sw: Swing, a: AttackDef) {
    const color = this.trail.mat.uniforms.uColor.value.getHex();
    const facing = a.spin ? this.atkFacing : this.facing;
    const f = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
    const rightW = new THREE.Vector3(-Math.cos(facing), 0, Math.sin(facing));
    const ct = Math.cos(sw.tilt), st = Math.sin(sw.tilt);
    const r = rightW.clone().multiplyScalar(ct).add(new THREE.Vector3(0, st, 0)).normalize();
    // note: rightW is character's right (-X rotated)
    const center = this.pos.clone().add(new THREE.Vector3(0, sw.h, 0)).addScaledVector(f, 0.3);
    const len = this.style.bladeLen;
    const span = a.spin ? Math.PI * 2 : 0;
    const a1 = a.spin ? sw.a0 + Math.sign(sw.a1 - sw.a0 || 1) * span : sw.a1;
    this.game.vfx.slash(center, f, r, sw.a0, a1, 0.5, 0.55 + len + (a.heavy ? 0.4 : 0), color, a.heavy ? 0.36 : 0.26);
  }
  meleeHits(a: AttackDef, _ang: number) {
    const fwd = this.forward(new THREE.Vector3());
    const range = (a.range + this.style.bladeLen - 1) * this.style.reach;
    for (const e of this.game.combat.enemiesOf('player')) {
      if (this.hitIds.has(e.id)) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) - e.radius;
      if (d > range) continue;
      const dy = (e.pos.y + e.height / 2) - (this.pos.y + 1);
      if (Math.abs(dy) > e.height / 2 + 1.6) continue;
      const ang = Math.abs(Math.atan2(dx * fwd.z - dz * fwd.x, dx * fwd.x + dz * fwd.z));
      if (a.arc < 6 && ang > a.arc / 2 + 0.25 && d > 0.6) continue;
      this.hitIds.add(e.id);
      this.dealDamage(e, a.dmg, a.posture * this.style.postureMul, a, new THREE.Vector3(dx, 0, dz).normalize());
    }
  }
  dealDamage(e: Actor, mult: number, posture: number, a: Partial<AttackDef> | null, dir: THREE.Vector3, skill = false) {
    const d = this.data;
    const w = d.weapon();
    let dmg = d.attack() * mult;
    if (skill) dmg *= d.skillMul() * (w?.enchant === 'aether' ? 1.25 : 1);
    if (this.buffs.fury > 0) dmg *= 1.25;
    dmg *= this.game.style.dmgMul();
    if (d.rank('b_wrath') && this.hp < this.maxHp * 0.5) dmg *= 1.25;
    if (this.atkKind === 'counter' && d.rank('g_counter')) dmg *= 1.5;
    if (w?.perk === 'aetherheart') dmg *= 1.15;
    const crit = this.nextCrit || Math.random() < d.critChance();
    if (crit) { dmg *= 1.75; this.nextCrit = false; }
    dmg *= 0.9 + Math.random() * 0.2;
    let post = posture * d.postureMul();
    if (w?.enchant === 'frost') post *= 1.3; if (w?.enchant === 'aether') post *= 1.2; if (w?.perk === 'colossus') post *= 1.4;
    const res = this.game.combat.applyHit(e, { dmg, posture: post, knock: a?.knock ?? 1, dir, source: this, heavy: !!a?.heavy, crit, element: w?.enchant ?? null, skill, launch: !!a?.launch, pos: e.center().addScaledVector(dir, -e.radius * 0.6) });
    if (res === 'hit' || res === 'killed' || res === 'broken') {
      this.hitCount++;
      this.game.style.hit(skill ? 'skill' + this.skillId : this.state === 'attack' ? this.atkKind + (this.atkKind === 'combo' ? this.comboIdx : '') : 'other', crit, !!a?.heavy);
      if (res === 'broken') this.game.style.add(10, 'break');
      this.energy = Math.min(100, this.energy + 4 * (1 + d.totalAttr('arc') * 0.03) * (d.rank('a_siphon') ? 1.3 : 1));
      if (d.rank('a_siphon')) this.stamina = Math.min(this.maxStamina, this.stamina + 3);
      if (w?.enchant === 'shadow') this.hp = Math.min(this.maxHp, this.hp + dmg * 0.03);
      if (w?.enchant === 'storm' && Math.random() < 0.25) this.chainLightning(e, dmg * 0.5);
      if (w?.perk === 'lifeleaf') this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.01);
      if ((w?.perk === 'sunfire' || w?.perk === 'aetherheart') && this.hitCount % 5 === 0) this.nova(e.pos, 4, 1.4, w.perk === 'sunfire' ? 0xffa020 : 0x40ffe0, null);
      if (w?.perk === 'aetherheart') this.stamina = Math.min(this.maxStamina, this.stamina + 2);
      if (a?.shake) this.game.combat.shake(a.shake * 0.6);
      if (res === 'killed') {
        if (w?.perk === 'bloodthirst') this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.08);
      }
      if (a?.hitstop) this.game.combat.hitstop(a.hitstop);
    }
    return res;
  }
  chainLightning(from: Actor, dmg: number) {
    const others = this.game.combat.enemiesOf('player').filter((o) => o !== from && o.pos.distanceTo(from.pos) < 8).slice(0, 3);
    let prev = from;
    for (const o of others) {
      this.game.vfx.bolt(prev.center(), o.center(), 0xc0a0ff);
      this.game.combat.applyHit(o, { dmg, posture: 5, knock: 0.3, dir: new THREE.Vector3(0, 0, 1), source: this, element: 'storm', noHitstop: true });
      prev = o;
    }
    audio.play('magic', 0.5, 1.5);
  }
  nova(at: THREE.Vector3, r: number, mult: number, color: number, el: any) {
    this.game.vfx.shockwave(at.clone().add(new THREE.Vector3(0, 0.2, 0)), r, color, 0.5);
    this.game.vfx.emit(at.clone().add(new THREE.Vector3(0, 0.5, 0)), 30, color, { speed: 8, life: 0.5 });
    for (const e of this.game.combat.enemiesOf('player')) if (e.pos.distanceTo(at) < r + e.radius) this.dealDamage(e, mult, 20, { knock: 2 }, e.pos.clone().sub(at).setY(0).normalize(), true);
    audio.play('wave', 0.6);
  }
  private doSlam(a: AttackDef) {
    const f = this.forward(new THREE.Vector3());
    const at = this.pos.clone().addScaledVector(f, this.atkKind === 'plunge' ? 0 : 1.6);
    at.y = this.game.env.ground(at.x, at.z, at.y + 1);
    const r = a.aoe ?? 3;
    const color = this.trail.mat.uniforms.uColor.value.getHex();
    this.game.vfx.shockwave(at.clone().add(new THREE.Vector3(0, 0.15, 0)), r * 1.2, color, 0.5);
    this.game.vfx.shockwave(at.clone().add(new THREE.Vector3(0, 0.15, 0)), r * 0.7, 0xffffff, 0.3);
    this.game.vfx.emit(at, 40, 0xc8b89a, { speed: 6, up: 5, life: 0.7, size: 0.45, grav: 12 });
    this.game.vfx.emit(at, 20, color, { speed: 8, up: 3, life: 0.5, size: 0.3 });
    this.game.engine.grade.uniforms.uWaveRadius.value = 0.001; (this.game as any).waveT = 0.0001; this.game.waveWorld.copy(at);
    this.game.combat.shake(a.shake ?? 0.6);
    audio.play('slam', 0.9);
    for (const e of this.game.combat.enemiesOf('player')) {
      if (this.hitIds.has(e.id)) continue;
      if (e.pos.distanceTo(at) < r + e.radius && Math.abs(e.pos.y - at.y) < 3) { this.hitIds.add(e.id); this.dealDamage(e, a.dmg, a.posture * this.style.postureMul, a, e.pos.clone().sub(at).setY(0).normalize()); }
    }
  }
  fireWave(mult: number, size = 1, color?: number) {
    const f = this.forward(new THREE.Vector3());
    const c = color ?? this.trail.mat.uniforms.uColor.value.getHex();
    const p = this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).addScaledVector(f, 1);
    const atk = this.data.attack();
    this.game.combat.spawnProjectile({ pos: p, vel: f.clone().multiplyScalar(26), radius: 1.5 * size, life: 0.7, team: 'player', hit: { dmg: atk * mult * this.data.skillMul(), posture: 15, knock: 1.5, source: this, skill: true, element: this.data.weapon()?.enchant ?? null }, color: c, pierce: true, size: 0.35 * size, shape: 'wave' });
    audio.play('wave', 0.7);
  }

  // ---------------- DODGE / BLOCK ----------------
  startDodge(dir: THREE.Vector3) {
    this.setState('dodge'); this.dodgeDir.copy(dir).setY(0).normalize();
    this.facing = Math.atan2(dir.x, dir.z);
    this.invuln = 0.34; this.perfectWindow = 0.2;
    this.atk = null; this.rig.armR.active = false; this.rig.armL.active = false;
    audio.play('dodge');
    this.game.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 8, 0xd8c8a8, { speed: 2, up: 0.5, life: 0.5, size: 0.4, grav: 0 });
  }
  private updateDodge(dt: number) {
    const k = this.stateT / 0.42;
    const speed = 13 * (1 - k * 0.6) * this.style.moveMul;
    this.vel.x = this.dodgeDir.x * speed; this.vel.z = this.dodgeDir.z * speed;
    if (this.stateT > 0.42) { this.setState('move'); this.vel.multiplyScalar(0.4); }
  }
  private updateBlock(dt: number, dir: THREE.Vector3, mag: number) {
    this.blockT += dt;
    const inp = this.game.input;
    this.vel.x = damp(this.vel.x, dir.x * 2 * mag, 10, dt); this.vel.z = damp(this.vel.z, dir.z * 2 * mag, 10, dt);
    const tgt = this.lockTarget && !this.lockTarget.dead ? this.lockTarget : this.game.nearestEnemy(this.pos, 10, this.facing);
    if (tgt) this.facing = dampAngle(this.facing, Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z), 10, dt);
    else if (mag > 0.1) this.facing = dampAngle(this.facing, Math.atan2(dir.x, dir.z), 8, dt);
    const rig = this.rig;
    rig.armR.active = true; rig.armR.pos.set(0.02, 1.35, 0.38); rig.armR.blade.set(1, 0.35, 0.15).normalize();
    rig.armL.active = true;
    if (this.style.type === 'dual') { rig.armL.pos.set(0.05, 1.25, 0.36); rig.armL.blade.set(-1, 0.4, 0.15).normalize(); }
    else rig.armL.pos.set(0.15, 1.32, 0.36), rig.armL.blade.set(1, 0.35, 0.15).normalize();
    if (!inp.held('block')) { this.setState('move'); rig.armR.active = false; rig.armL.active = false; }
  }
  parryWindow() { return 0.2 + this.data.rank('g_parry') * 0.05; }

  takeHit(h: HitInfo): HitResult {
    if (this.dead) return 'immune';
    if (this.cutscene) return 'immune';
    if (this.state === 'dodge' || this.invuln > 0 || (this.state === 'skill' && this.skillData.invuln)) {
      if (this.state === 'dodge' && this.perfectWindow > 0) this.perfectDodge(h);
      return 'dodged';
    }
    const src = h.source;
    const facingSrc = src ? Math.abs(angleDiff(this.facing, Math.atan2(src.pos.x - this.pos.x, src.pos.z - this.pos.z))) < 1.4 : true;
    // bastion auto-parry
    if (this.bastionT > 0 && !h.unblockable) { this.onParry(src); return 'parried'; }
    if (this.state === 'block' && facingSrc) {
      if (this.blockT < this.parryWindow() && !(h.unblockable && h.heavy && !src)) { this.onParry(src); return 'parried'; }
      if (!h.unblockable) {
        const cost = h.dmg * 0.6 / this.style.blockMul + 6;
        this.stamina -= cost; this.staminaDelay = 1;
        if (this.stamina <= 0) {
          this.stamina = 0; this.setState('stagger'); this.applyDamage(h.dmg * 0.5); this.game.combat.shake(0.5);
          events.emit('toast', 'Guarda quebrada!'); audio.play('break');
          return 'hit';
        }
        this.applyDamage(h.dmg * (0.12 / this.style.blockMul));
        this.vel.addScaledVector(h.dir, 2 * h.knock);
        return 'blocked';
      }
    }
    // shield
    let dmg = h.dmg;
    if (this.shieldHp > 0) { const ab = Math.min(this.shieldHp, dmg); this.shieldHp -= ab; dmg -= ab; if (dmg <= 0) return 'blocked'; }
    this.applyDamage(dmg);
    this.flash = 1;
    audio.play('hurt', 0.7);
    this.game.combat.shake(0.3 + Math.min(0.6, dmg / this.maxHp * 3));
    events.emit('playerHurt', dmg);
    if (this.hp <= 0) {
      if (this.data.rank('g_second') && this.secondChanceCd <= 0) {
        this.hp = this.maxHp * 0.3; this.secondChanceCd = 300; this.invuln = 1.5;
        this.game.vfx.pillar(this.pos, 6, 1.4, 0xffd070, 0.8); events.emit('toast', 'Segunda Chance!'); audio.play('perfect');
        return 'hit';
      }
      this.hp = 0; this.dead = true; this.setState('dead'); this.dismount();
      events.emit('playerDied');
      return 'killed';
    }
    // poise: heavy hits stagger; light hits flinch only during non-attack states or if not hyper-armor
    const hyper = this.state === 'attack' && this.style.type === 'great' && this.atkT > (this.atk?.windup ?? 0) * 0.5;
    if (!hyper && this.state !== 'skill') {
      if (h.heavy || h.knock > 2.5) { this.setState('knock'); this.vel.copy(h.dir).multiplyScalar(6 * Math.min(2, h.knock / 2)).setY(3); this.grounded = false; }
      else { this.setState('stagger'); this.vel.addScaledVector(h.dir, 2.5 * h.knock); }
      this.atk = null; this.rig.armR.active = false; this.rig.armL.active = false;
    }
    if (h.element === 'flame') { this.burn = 3; this.burnDps = h.dmg * 0.08; }
    if (h.element === 'frost') this.slow = 2;
    return 'hit';
  }
  applyDamage(d: number) {
    const def = this.data.defense() * (this.buffs.iron > 0 ? 1.3 : 1);
    const ng = 1 + this.data.ngPlus * 0.0;
    this.hp -= d * (100 / (100 + def)) * ng;
  }
  onDotDeath() { this.hp = 1; }
  private onParry(src: Actor | null) {
    this.counterWindow = 1.1;
    this.stamina = Math.min(this.maxStamina, this.stamina + 12);
    this.energy = Math.min(100, this.energy + 8);
    if (src && (src as any).onParried) (src as any).onParried(this);
    this.data.count('parries');
    events.emit('parry');
    if (this.data.rank('g_counter')) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.03);
  }
  private perfectDodge(h: HitInfo) {
    this.perfectWindow = 0;
    const dur = 1.4 * (this.data.rank('a_time') ? 1.6 : 1);
    this.game.combat.slowmo(0.22, dur * 0.22 + 0.15);
    (this.game as any).witchTime = dur;
    if (this.data.rank('a_time')) this.nextCrit = true;
    this.stamina = Math.min(this.maxStamina, this.stamina + 20);
    this.game.vfx.shockwave(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 3, 0x80c8ff, 0.5, true);
    this.game.vfx.emit(this.center(), 30, 0x80c8ff, { speed: 4, life: 0.6, grav: 0 });
    audio.play('perfect');
    this.data.count('perfectDodges');
    events.emit('perfectDodge');
    if (this.data.weapon()?.perk === 'shadowstep') for (const k in this.cooldowns) this.cooldowns[k] *= 0.7;
    void h;
  }

  // ---------------- SKILLS ----------------
  tryCastSkill(id: string, ult: boolean) {
    if (!id) { events.emit('toast', ult ? 'Nenhuma habilidade suprema aprendida.' : 'Espaço de habilidade vazio. Equipe uma habilidade no menu de Habilidades.'); return; }
    const def = ACTIVE_SKILLS[id];
    if (!def) return;
    if (!(this.state === 'move' || this.state === 'attack' && this.canCancel() || this.state === 'block')) return;
    if (def.ult) { if (this.energy < 100) { events.emit('toast', 'Energia suprema insuficiente.'); audio.play('error'); return; } }
    else {
      if ((this.cooldowns[id] || 0) > 0) { audio.play('error'); return; }
      if (!this.useStamina(def.stamina)) return;
      this.cooldowns[id] = def.cd * this.data.cooldownMul();
    }
    if (def.ult) this.energy = 0;
    this.setDrawn(true);
    this.skillId = id; this.skillT = 0; this.skillData = { hits: new Set<number>(), tick: 0 };
    this.setState('skill');
    this.faceTarget(1);
    this.atk = null;
    this.data.count('skillsUsed');
    audio.play(def.ult ? 'ult' : 'skill');
    events.emit('localSkill', id, this.data.attack() * this.data.skillMul());
    const g = this.game;
    switch (id) {
      case 'wave': this.fireWave(2.4, 1.4); this.skillData.dur = 0.35; this.skillData.trail = true; break;
      case 'gale': this.skillData.dur = 0.3; this.skillData.invuln = true; this.skillData.trail = true; this.skillData.dash = true; break;
      case 'cyclone': this.skillData.dur = 1.8; this.skillData.trail = true; break;
      case 'bastion': this.bastionT = 4; this.skillData.dur = 0.4; g.vfx.pillar(this.pos, 3, 1.3, 0xffc040, 0.6); break;
      case 'moonfall': this.skillData.dur = 3; this.vel.set(0, 17, 0); this.grounded = false; this.skillData.phase = 0; this.skillData.invuln = true; break;
      case 'spectral': {
        this.skillData.dur = 0.5;
        const tg = g.combat.enemiesOf('player').filter((e) => e.pos.distanceTo(this.pos) < 25);
        for (let i = 0; i < 5; i++) {
          const ang = this.facing + (i - 2) * 0.5;
          const tgt = tg.length ? tg[i % tg.length] : null;
          g.combat.spawnProjectile({ pos: this.center().add(new THREE.Vector3(Math.sin(ang), 0.5 + i * 0.1, Math.cos(ang))), vel: new THREE.Vector3(Math.sin(ang) * 14, 4, Math.cos(ang) * 14), team: 'player', homing: tgt, life: 2.5, color: 0x80ffe0, shape: 'blade', size: 0.35, hit: { dmg: this.data.attack() * 1.3 * this.data.skillMul(), posture: 12, knock: 1, source: this, skill: true } });
        }
        break;
      }
      case 'dance': {
        this.skillData.dur = 2.2; this.skillData.invuln = true; this.skillData.trail = true;
        this.skillData.targets = g.combat.enemiesOf('player').filter((e) => e.pos.distanceTo(this.pos) < 16).slice(0, 10);
        this.skillData.origin = this.pos.clone();
        g.combat.slowmo(0.15, 1.8);
        break;
      }
      case 'fortress': {
        this.skillData.dur = 0.8; this.shieldHp = this.maxHp * 0.4; this.shieldT = 10; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4);
        g.vfx.pillar(this.pos, 8, 3, 0xffd070, 1); g.vfx.shockwave(this.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 8, 0xffd070, 0.6);
        for (const e of g.combat.enemiesOf('player')) if (e.pos.distanceTo(this.pos) < 8) this.dealDamage(e, 1.5, 40, { knock: 5, heavy: true }, e.pos.clone().sub(this.pos).setY(0).normalize(), true);
        break;
      }
      case 'judgement': this.skillData.dur = 2.6; this.skillData.invuln = true; g.combat.slowmo(0.5, 0.4); break;
    }
  }
  private updateSkill(dt: number, dir: THREE.Vector3, mag: number) {
    const s = this.skillData; this.skillT += dt;
    const g = this.game;
    const rig = this.rig;
    const fwd = this.forward(new THREE.Vector3());
    const hitAround = (r: number, mult: number, post: number, knock = 1) => {
      for (const e of g.combat.enemiesOf('player')) if (e.pos.distanceTo(this.pos) < r + e.radius) this.dealDamage(e, mult, post, { knock }, e.pos.clone().sub(this.pos).setY(0).normalize(), true);
    };
    switch (this.skillId) {
      case 'wave': rig.armR.active = true; this.swingFrame({ a0: 1.8, a1: -1.6, tilt: 0.3, h: 1.3, hand: 'R' }, 1.8 - 3.4 * Math.min(1, this.skillT / 0.15), rig.armR.pos, rig.armR.blade, 'R'); break;
      case 'gale': {
        this.vel.x = fwd.x * 42; this.vel.z = fwd.z * 42; this.vel.y = 0;
        rig.armR.active = true; rig.armR.pos.set(0.35, 1.1, -0.2); rig.armR.blade.set(0.2, 0, -1).normalize();
        for (const e of g.combat.enemiesOf('player')) if (!s.hits.has(e.id) && e.pos.distanceTo(this.pos) < 3 + e.radius) { s.hits.add(e.id); this.dealDamage(e, 2.6, 30, { knock: 1.5, heavy: true }, fwd, true); }
        g.vfx.emit(this.center(), 3, 0x9fe8ff, { speed: 1, life: 0.4, size: 0.4, grav: 0 });
        if (this.skillT >= s.dur) { this.vel.multiplyScalar(0.15); g.vfx.slash(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), fwd.clone().negate(), new THREE.Vector3(-fwd.z, 0, fwd.x), -0.5, 0.5, 0.5, 8, 0x9fe8ff, 0.4); }
        break;
      }
      case 'cyclone': {
        this.facing += dt * 22;
        rig.armR.active = true; rig.armR.pos.set(-0.6, 1.2, 0.2); rig.armR.blade.set(-1, 0, 0.1).normalize();
        this.vel.x = damp(this.vel.x, dir.x * 4 * mag, 6, dt); this.vel.z = damp(this.vel.z, dir.z * 4 * mag, 6, dt);
        s.tick -= dt;
        if (s.tick <= 0) {
          s.tick = 0.15; audio.play('swing', 0.6, 1.2);
          hitAround(4.2, 0.55, 8, 0.2);
          for (const e of g.combat.enemiesOf('player')) if (e.pos.distanceTo(this.pos) < 8 && !e.isBoss) e.pos.lerp(this.pos, 0.06);
          g.vfx.slash(this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), fwd, new THREE.Vector3(-fwd.z, 0, fwd.x), 0, Math.PI * 2, 2, 4.2, 0xffd070, 0.2);
        }
        break;
      }
      case 'moonfall': {
        if (s.phase === 0 && this.vel.y < 0) { s.phase = 1; this.vel.y = -40; const t = this.lockTarget ?? g.nearestEnemy(this.pos, 14, this.facing); if (t) { this.vel.x = (t.pos.x - this.pos.x) * 2; this.vel.z = (t.pos.z - this.pos.z) * 2; } }
        rig.armR.active = true; rig.armR.pos.set(-0.1, 1.9, 0.1); rig.armR.blade.set(0, 1, -0.2).normalize();
        if (s.phase === 1 && this.grounded) {
          s.phase = 2; s.dur = this.skillT + 0.45;
          g.vfx.shockwave(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 9, 0xa0a0ff, 0.6);
          g.vfx.pillar(this.pos, 10, 2.5, 0xa0a0ff, 0.6);
          g.vfx.emit(this.pos, 60, 0xa0a0ff, { speed: 10, up: 6, life: 0.8, size: 0.4 });
          g.engine.grade.uniforms.uWaveRadius.value = 0.001; (g as any).waveT = 0.0001; g.waveWorld.copy(this.pos);
          g.combat.shake(1.2); audio.play('slam');
          hitAround(7, 3.8, 60, 4);
        }
        if (s.phase < 2) s.dur = this.skillT + 1;
        break;
      }
      case 'dance': {
        const tg: Actor[] = s.targets;
        const per = 1.8 / Math.max(1, tg.length);
        const idx = Math.floor(this.skillT / per);
        if (idx < tg.length && idx !== s.last) {
          s.last = idx; const e = tg[idx];
          if (!e.dead) {
            const from = this.pos.clone();
            const ang = Math.random() * Math.PI * 2;
            this.pos.set(e.pos.x + Math.sin(ang) * 2, e.pos.y, e.pos.z + Math.cos(ang) * 2);
            this.facing = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
            g.vfx.slash(e.center(), new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), new THREE.Vector3(0, 1, 0), -1, 1, 0.3, 3, 0xffffff, 0.3);
            g.vfx.bolt(from.add(new THREE.Vector3(0, 1, 0)), this.center(), 0xffffff);
            this.dealDamage(e, 4.5, 50, { knock: 1, heavy: true }, new THREE.Vector3(-Math.sin(ang), 0, -Math.cos(ang)), true);
            audio.play('swingHeavy', 0.8, 1.4);
          }
        }
        this.vel.set(0, 0, 0);
        rig.armR.active = true; rig.armR.pos.set(0.4, 1.1, -0.3); rig.armR.blade.set(0.3, -0.2, -1).normalize();
        if (this.skillT >= s.dur - 0.05 && !s.finished) { s.finished = true; g.vfx.flash(this.center(), 4, 0xffffff, 0.3); g.combat.shake(1); }
        break;
      }
      case 'execute': {
        const e: Actor = s.target; this.vel.set(0, 0, 0);
        const k = this.skillT;
        // raise the blade high, then a brutal downward cut
        const ang = k < 0.38 ? 1.9 + k * 0.6 : Math.max(-1.7, 2.1 - (k - 0.38) * 22);
        rig.armR.active = true; rig.armL.active = this.style.type !== 'dual';
        this.swingFrame({ a0: 2, a1: -1.7, tilt: 1.35, h: 1.45, hand: 'both' }, ang, rig.armR.pos, rig.armR.blade, 'R');
        rig.armL.pos.copy(rig.armR.pos).addScaledVector(rig.armR.blade, -0.12).add(new THREE.Vector3(0.06, -0.02, 0)); rig.armL.blade.copy(rig.armR.blade);
        rig.lean = k > 0.38 ? 0.4 : -0.1;
        if (k > 0.1 && k < 0.38 && Math.random() < 0.6) g.vfx.emit(this.bladePoints(this.weaponMesh!)[1], 2, 0xfff0a0, { speed: 1, up: 1, life: 0.4, size: 0.22, grav: -1 });
        if (!s.done && k >= 0.46) {
          s.done = true;
          const dirE = new THREE.Vector3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize();
          this.nextCrit = true;
          if (!e.dead) this.dealDamage(e, e.isBoss ? 5 : 9, 0, { heavy: true, knock: 3, hitstop: 0.22, shake: 1.6 }, dirE, false);
          const color = this.trail.mat.uniforms.uColor.value.getHex();
          g.vfx.slash(e.center(), fwd, new THREE.Vector3(0, 1, 0), -1.2, 1.2, 0.4, 4.5, 0xffffff, 0.45);
          g.vfx.slash(e.center(), fwd, new THREE.Vector3(0, 1, 0), -1.0, 1.0, 0.4, 3.6, color, 0.5);
          g.vfx.shockwave(e.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 5, color, 0.5);
          g.vfx.pillar(e.pos, 7, 1.2, 0xfff0a0, 0.5);
          g.vfx.emit(e.center(), 60, color, { speed: 11, up: 4, life: 0.8, size: 0.35 });
          g.engine.grade.uniforms.uWaveRadius.value = 0.001; (g as any).waveT = 0.0001; g.waveWorld.copy(e.pos);
          g.combat.slowmo(0.12, 0.5);
          audio.play('crit'); audio.play('slam', 0.8);
          g.style.add(30, 'execute');
          this.energy = Math.min(100, this.energy + 15);
          events.emit('execution');
        }
        break;
      }
      case 'judgement': {
        s.tick -= dt; this.vel.set(0, 0, 0);
        rig.armR.active = true; rig.armR.pos.set(-0.1, 2.0, 0.2); rig.armR.blade.set(0, 1, 0).normalize();
        if (s.tick <= 0 && this.skillT < 2.2) {
          s.tick = 0.09;
          const near = g.combat.enemiesOf('player').filter((e) => e.pos.distanceTo(this.pos) < 14);
          const p = near.length && Math.random() < 0.6 ? near[Math.floor(Math.random() * near.length)].pos.clone() : this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 22, 0, (Math.random() - 0.5) * 22));
          p.y = g.env.ground(p.x, p.z, p.y + 2);
          g.vfx.pillar(p, 14, 0.5, 0xfff0a0, 0.45);
          g.vfx.shockwave(p.clone().add(new THREE.Vector3(0, 0.15, 0)), 2.5, 0xfff0a0, 0.35);
          for (const e of g.combat.enemiesOf('player')) if (e.pos.distanceTo(p) < 2.6 + e.radius) this.dealDamage(e, 1.6, 15, { knock: 0.5 }, new THREE.Vector3(0, 0, 1), true);
          audio.play('magic', 0.4, 2);
        }
        break;
      }
    }
    if (this.skillT >= (s.dur ?? 0.4)) { this.setState('move'); rig.armR.active = false; rig.armL.active = false; this.skillData = {}; }
  }
  useConsumable(id: string) {
    if (!this.data.hasStack(id)) { events.emit('toast', `Você não tem ${STACKS[id]?.name ?? 'esse item'}.`); audio.play('error'); return; }
    if ((this.cooldowns['_potion'] || 0) > 0) return;
    this.cooldowns['_potion'] = 1.2;
    this.data.removeStack(id);
    switch (id) {
      case 'potion': this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4); break;
      case 'potion_big': this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.85); break;
      case 'elixir_stam': this.buffs.vigor = 90; break;
      case 'tonic_fury': this.buffs.fury = 90; break;
      case 'tonic_iron': this.buffs.iron = 90; break;
      case 'stew': this.buffs.regen = 10; this.buffs.regenRate = this.maxHp * 0.03; break;
      case 'honeybread': this.buffs.regen = 6; this.buffs.regenRate = this.maxHp * 0.025; break;
    }
    this.game.vfx.emit(this.center(), 20, id.includes('potion') ? 0xff5a7a : 0x8aff8a, { speed: 2, up: 2, life: 0.8, grav: -2 });
    audio.play('pickup');
    this.data.count('consumablesUsed');
    events.emit('toast', `${STACKS[id].name} usado.`);
  }

  /** Idle animation + cosmetics while the game is paused in the wardrobe. */
  preview(dt: number, t: number) { this.updateCosmetics(dt, t); this.animate(dt, t, 'idle', 0); }
  // ---------------- ANIMATION ----------------
  private animate(dt: number, t: number, ls: LocoState, extra: number) {
    const rig = this.rig;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    rig.pose(dt, ls, hs, t, extra);
    // drawn-weapon idle arms
    if (this.drawn && (this.state === 'move' || this.state === 'charge') && !this.mounted) {
      const st = this.style.type;
      if (this.state === 'charge') {
        rig.armR.active = true; rig.armR.pos.set(-0.42, 1.15, -0.25); rig.armR.blade.set(-0.35, 0.35, -1).normalize();
        if (st !== 'dual') { rig.armL.active = true; rig.armL.pos.set(-0.3, 1.12, -0.12); rig.armL.blade.copy(rig.armR.blade); }
        else { rig.armL.active = true; rig.armL.pos.set(0.42, 1.15, -0.25); rig.armL.blade.set(0.35, 0.35, -1).normalize(); }
        rig.twist = 0.4;
      } else {
        const bob = Math.sin(t * 2) * 0.02;
        if (st === 'great') { rig.armR.active = true; rig.armR.pos.set(-0.22, 1.25 + bob, 0.22); rig.armR.blade.set(0.15, 0.65, -0.75).normalize(); rig.armL.active = false; }
        else if (st === 'dual') { rig.armR.active = true; rig.armR.pos.set(-0.3, 0.95 + bob, 0.15); rig.armR.blade.set(-0.2, -0.3, -1).normalize(); rig.armL.active = true; rig.armL.pos.set(0.3, 0.95 + bob, 0.15); rig.armL.blade.set(0.2, -0.3, -1).normalize(); }
        else { rig.armR.active = true; rig.armR.pos.set(-0.28, 0.98 + bob, 0.28); rig.armR.blade.set(-0.15, -0.28, 1).normalize(); rig.armL.active = st === 'long' && hs < 1; rig.armL.pos.set(-0.2, 1.0, 0.26); rig.armL.blade.copy(rig.armR.blade); }
        rig.twist = 0; rig.lean = 0;
      }
    } else if (this.state === 'move' || this.state === 'swim' || this.state === 'climb' || this.state === 'dodge' || this.state === 'stagger' || this.state === 'knock' || this.state === 'dead') {
      rig.armR.active = false; rig.armL.active = false; rig.twist = 0; rig.lean = 0;
    }
    const capeVel = hs + Math.max(0, -this.vel.y) * 0.5;
    rig.apply(dt, this.state === 'attack' ? 22 : 14, capeVel, t);
    // flash on hit
    if (this.flash > 0.5) rig.root.position.x += (Math.random() - 0.5) * 0.04;
  }
}
