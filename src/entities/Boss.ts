import * as THREE from 'three';
import type { Game } from '../game/Game';
import { Actor, HitInfo, HitResult } from '../combat/Combat';
import { HumanoidRig, LocoState } from './Rig';
import { buildHumanoid, buildWeapon, HumanSpec, WeaponKind, WeaponMesh } from './Models';
import { swingPoint } from './Enemy';
import { damp, dampAngle, angleDiff, clamp } from '../core/math';
import { audio } from '../audio/Audio';
import { glow, toon } from '../world/Materials';
import { events } from '../core/Events';
import { Swing } from '../combat/Moves';

const D = Math.PI / 180;
export type PatternId = 'swipe' | 'slam' | 'combo' | 'spikes' | 'rain' | 'fan' | 'charge' | 'summon' | 'beam' | 'leap' | 'nova' | 'teleport' | 'ring' | 'orbit' | 'quick';
export interface BossPhase { hp: number; patterns: PatternId[]; speed: number; line?: string; aggression: number }
export interface BossDef {
  id: string; name: string; title: string; human: HumanSpec; weapon: WeaponKind; weapon2?: WeaponKind; wGlow: number; color: number; scale: number;
  hp: number; atk: number; def: number; posture: number; phases: BossPhase[]; summon?: string; weakpoint: 'chest' | 'back' | 'head';
  extras?: (rig: HumanoidRig) => void; hover?: number; element?: 'flame' | 'frost' | 'shadow' | 'storm'; music?: string; xp: number; gold: number;
}
const wings = (color: number) => (rig: HumanoidRig) => {
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * 0.12, 0.15, -0.15); rig.chest.add(g);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.08, 1.1 - i * 0.15, 4), glow(color, 0.75));
      f.position.set(s * (0.35 + i * 0.12), 0.25 - i * 0.12, -0.1); f.rotation.z = -s * (1.0 + i * 0.25); g.add(f);
    }
    (g as any).isWing = s;
  }
};
const antlers = (rig: HumanoidRig) => {
  const m = toon(0x6a4a2a, { rim: 0.5 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.35 - i * 0.04, 5), m);
    b.position.set(s * (0.1 + i * 0.07), 0.3 + i * 0.08, -0.02 - i * 0.02); b.rotation.z = -s * (0.5 + i * 0.25); b.castShadow = true; rig.head.add(b);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), toon(0x5aa83a)); leaf.position.set(s * (0.18 + i * 0.09), 0.44 + i * 0.09, -0.02); rig.head.add(leaf);
  }
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x4a8a2a)); moss.position.y = 0.2; moss.scale.set(1.2, 0.5, 1.1); rig.chest.add(moss);
};
const fourArms = (rig: HumanoidRig) => {
  // extra decorative arms (static ornament plates)
  const m = toon(0xc8902a, { rim: 0.7 });
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.35, 3, 6), m); a.position.set(s * 0.25, -0.02, 0.02); a.rotation.z = s * 0.9; rig.chest.add(a); const sun = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 20), glow(0xffa020, 0.8)); sun.position.set(0, 0.25, -0.2); rig.chest.add(sun); }
};
const tentacles = (rig: HumanoidRig) => {
  const m = toon(0x2a0a2a, { rim: 0.8, emissive: 0x400030, emissiveIntensity: 0.5 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const t = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.9, 5), m); t.position.set(Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.15 - 0.1); t.rotation.set(Math.sin(a) * 0.8 - 0.4, 0, Math.cos(a) * 0.9); rig.chest.add(t); }
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.5, 6), toon(0x1a0a1a)); h.position.set(s * 0.12, 0.3, 0); h.rotation.z = -s * 0.4; rig.head.add(h); }
};

export const BOSSES: Record<string, BossDef> = {
  grovewarden: { id: 'grovewarden', name: 'Thalor', title: 'O Guardião do Bosque Corrompido', human: { skin: 0x6a4a2a, coat: 0x4a3a1a, coat2: 0x5a7a2a, armor: 0x5a4a2a, eyes: 0x80ff40, eyeGlow: true, hairStyle: 'none', bulk: 1.5, skirt: true }, weapon: 'mace', wGlow: 0x80ff40, color: 0x80ff40, scale: 3.4, hp: 2600, atk: 18, def: 8, posture: 700, weakpoint: 'chest', extras: antlers, summon: 'thornling', xp: 900, gold: 400,
    phases: [{ hp: 1, patterns: ['swipe', 'slam', 'spikes', 'combo'], speed: 3, aggression: 0.8 }, { hp: 0.55, patterns: ['slam', 'spikes', 'summon', 'rain', 'combo', 'leap'], speed: 3.6, aggression: 1, line: 'A floresta... grita... por mim!' }] },
  hrimvald: { id: 'hrimvald', name: 'Hrimvald', title: 'O Tirano Congelado', human: { skin: 0x9ab8d8, coat: 0x2a4a6a, armor: 0xb8d8f0, eyes: 0x60f0ff, eyeGlow: true, helmet: 'crown', bulk: 1.5, cape: 0x1a3a5a, beard: 0xe8f0ff, pads: true }, weapon: 'greataxe', wGlow: 0x80e8ff, color: 0x80e8ff, scale: 3.3, hp: 5200, atk: 28, def: 16, posture: 1000, weakpoint: 'back', element: 'frost', summon: 'frost_wolf', xp: 2200, gold: 900,
    phases: [{ hp: 1, patterns: ['swipe', 'combo', 'spikes', 'charge'], speed: 3.2, aggression: 0.85 }, { hp: 0.6, patterns: ['combo', 'spikes', 'rain', 'leap', 'fan', 'charge'], speed: 3.8, aggression: 1, line: 'Irmã... perdoe-me... o gelo me tem!' }, { hp: 0.25, patterns: ['nova', 'rain', 'spikes', 'leap', 'combo', 'summon'], speed: 4.2, aggression: 1.2, line: 'NEVASCA ETERNA!' }] },
  colossus: { id: 'colossus', name: 'Sarkhan', title: 'O Colosso Devorador de Sóis', human: { skin: 0xc8902a, coat: 0x6a4a1a, armor: 0xe0a840, trim: 0xff8020, eyes: 0xff6020, eyeGlow: true, helmet: 'visor', bulk: 1.7, hairStyle: 'none', skirt: false }, weapon: 'great', weapon2: 'great', wGlow: 0xff8020, color: 0xff8020, scale: 3.7, hp: 8400, atk: 36, def: 26, posture: 1400, weakpoint: 'chest', element: 'flame', extras: fourArms, summon: 'scarab', xp: 4200, gold: 1600,
    phases: [{ hp: 1, patterns: ['swipe', 'beam', 'slam', 'fan'], speed: 3, aggression: 0.8 }, { hp: 0.6, patterns: ['beam', 'rain', 'combo', 'charge', 'fan'], speed: 3.5, aggression: 1, line: 'NÚCLEO SOLAR: SOBRECARGA.' }, { hp: 0.3, patterns: ['beam', 'nova', 'rain', 'summon', 'combo', 'leap'], speed: 4, aggression: 1.25, line: 'PROTOCOLO FINAL: INCINERAR PRISIONEIRO.' }] },
  morwen: { id: 'morwen', name: 'Morwen', title: 'A Rainha Oca de Duskhollow', human: { skin: 0xb8a8c8, coat: 0x2a1a3a, coat2: 0x6a2a6a, hair: 0x1a0a2a, hairStyle: 'long', helmet: 'crown', eyes: 0xd040ff, eyeGlow: true, cape: 0x3a0a4a, trim: 0xc080ff }, weapon: 'scythe', wGlow: 0xc040ff, color: 0xc040ff, scale: 2.7, hp: 11000, atk: 44, def: 28, posture: 1500, weakpoint: 'head', element: 'shadow', hover: 0.6, summon: 'hollow_soldier', xp: 7000, gold: 2600,
    phases: [{ hp: 1, patterns: ['swipe', 'teleport', 'fan', 'orbit', 'combo'], speed: 4.5, aggression: 0.9 }, { hp: 0.55, patterns: ['teleport', 'rain', 'orbit', 'summon', 'combo', 'ring'], speed: 5, aggression: 1.1, line: 'Aldric me prometeu a eternidade... e eu a tomei!' }, { hp: 0.25, patterns: ['teleport', 'ring', 'rain', 'fan', 'nova', 'quick'], speed: 5.5, aggression: 1.3, line: 'Ajoelhe-se diante da Rainha!' }] },
  aurelion: { id: 'aurelion', name: 'Aurelion', title: 'A Última Sentinela da Primeira Luz', human: { skin: 0xf8f0e0, coat: 0xf0e8d0, armor: 0xffe8a0, trim: 0x40e0ff, eyes: 0xffffff, eyeGlow: true, helmet: 'visor', cape: 0xfff0d0, bulk: 1.3, hairStyle: 'none' }, weapon: 'great', wGlow: 0xfff0a0, color: 0xfff0a0, scale: 3.2, hp: 15000, atk: 52, def: 34, posture: 1800, weakpoint: 'back', extras: wings(0xfff0a0), summon: 'sentinel', xp: 11000, gold: 4000,
    phases: [{ hp: 1, patterns: ['swipe', 'combo', 'leap', 'spikes'], speed: 4, aggression: 0.9 }, { hp: 0.6, patterns: ['leap', 'rain', 'beam', 'combo', 'charge'], speed: 4.5, aggression: 1.1, line: 'Portador... você não sabe o que desperta!' }, { hp: 0.3, patterns: ['rain', 'beam', 'nova', 'leap', 'ring', 'quick'], speed: 5, aggression: 1.3, line: 'Que a Primeira Luz me julgue!' }] },
  aldric: { id: 'aldric', name: 'Aldric', title: 'Grão-Mestre da Ordem Caída', human: { skin: 0xe8c8b0, coat: 0x1a1a2a, coat2: 0x5a1a3a, hair: 0xc8c8d0, hairStyle: 'short', armor: 0x3a2a4a, eyes: 0xff2060, eyeGlow: true, cape: 0x2a0a1a, beard: 0xc8c8d0, trim: 0xff2060 }, weapon: 'katana', wGlow: 0xff2060, color: 0xff2060, scale: 1.25, hp: 9000, atk: 48, def: 30, posture: 1100, weakpoint: 'chest', element: 'shadow', xp: 6000, gold: 3000,
    phases: [{ hp: 1, patterns: ['quick', 'combo', 'teleport', 'fan', 'charge'], speed: 7, aggression: 1.2 }, { hp: 0.5, patterns: ['quick', 'combo', 'teleport', 'rain', 'orbit', 'charge'], speed: 8, aggression: 1.4, line: 'Você luta como Corvin lhe ensinou. Fui eu quem ensinou Corvin.' }] },
  vaelzhar: { id: 'vaelzhar', name: "Vael'Zhar", title: 'A Corrupção Ancestral', human: { skin: 0x2a0a2a, coat: 0x1a0a1a, coat2: 0x5a0a3a, armor: 0x3a0a2a, eyes: 0xff2050, eyeGlow: true, hairStyle: 'none', bulk: 1.8, helmet: 'horned', skirt: true, trim: 0xff2050 }, weapon: 'great', wGlow: 0xff2050, color: 0xff2050, scale: 5.2, hp: 26000, atk: 56, def: 32, posture: 2600, weakpoint: 'chest', element: 'shadow', extras: tentacles, summon: 'abyss_spawn', xp: 20000, gold: 8000,
    phases: [{ hp: 1, patterns: ['swipe', 'slam', 'spikes', 'fan', 'beam'], speed: 3, aggression: 0.9 }, { hp: 0.66, patterns: ['rain', 'beam', 'summon', 'spikes', 'nova', 'combo'], speed: 3.5, aggression: 1.1, line: 'EU SOU O QUE O ÉTER ESQUECEU.' }, { hp: 0.33, patterns: ['ring', 'rain', 'beam', 'nova', 'leap', 'orbit', 'spikes'], speed: 4, aggression: 1.35, line: 'OS CORAÇÕES... SÃO MEUS!' }] },
};

type BState = 'intro' | 'idle' | 'pattern' | 'broken' | 'transition' | 'dead';
export class Boss extends Actor {
  def: BossDef; rig: HumanoidRig; root: THREE.Group;
  weapon: WeaponMesh; weapon2: WeaponMesh | null = null;
  state: BState = 'intro'; stateT = 0;
  phase = 0;
  atk: number; defense: number;
  script: { at: number; fn: () => void; done?: boolean }[] = [];
  patDur = 0; patT = 0; pat: PatternId | null = null;
  anim: { kind: 'swing' | 'cast' | 'slam' | 'idle' | 'charge'; sw?: Swing[]; t0: number; t1: number; hand2?: boolean } = { kind: 'idle', t0: 0, t1: 0 };
  idleT = 1.5;
  weak: THREE.Mesh; weakExposed = 0;
  brokenT = 0;
  recentHits: number[] = [];
  lastPat: PatternId | null = null;
  arenaCenter = new THREE.Vector3(); arenaR = 30;
  hpScale: number;
  constructor(public game: Game, def: BossDef, pos: THREE.Vector3, opts: { ascended?: boolean } = {}) {
    super();
    this.def = def; this.isBoss = true; this.name = def.name;
    const ng = (1 + game.data.ngPlus * 0.7) * (opts.ascended ? 1.8 : 1);
    this.hpScale = ng;
    this.maxHp = this.hp = Math.round(def.hp * ng);
    this.atk = def.atk * ng; this.defense = def.def * (opts.ascended ? 1.4 : 1);
    this.maxPosture = def.posture * (opts.ascended ? 1.3 : 1);
    this.radius = 0.5 * def.scale; this.height = 1.9 * def.scale;
    this.rig = buildHumanoid(def.human, def.scale);
    this.root = this.rig.root;
    def.extras?.(this.rig);
    this.weapon = buildWeapon(def.weapon, { glowColor: def.wGlow });
    this.rig.handR.add(this.weapon.group);
    if (def.weapon2) { this.weapon2 = buildWeapon(def.weapon2, { glowColor: def.wGlow }); this.rig.handL.add(this.weapon2.group); }
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    // weak point
    this.weak = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), glow(def.color, 1));
    const wp = def.weakpoint;
    if (wp === 'chest') { this.rig.chest.add(this.weak); this.weak.position.set(0, 0.1, 0.18); }
    else if (wp === 'back') { this.rig.chest.add(this.weak); this.weak.position.set(0, 0.12, -0.2); }
    else { this.rig.head.add(this.weak); this.weak.position.set(0, 0.32, 0.05); }
    this.weak.scale.setScalar(0.5);
    this.pos.copy(pos); this.arenaCenter.copy(pos);
    this.root.position.copy(pos);
    game.engine.scene.add(this.root);
    this.team = 'enemy';
    this.level = 99;
  }
  get player() { return this.game.player; }
  setState(s: BState) { this.state = s; this.stateT = 0; }
  phaseDef() { return this.def.phases[this.phase]; }

  update(dt: number, t: number) {
    this.updateStatus(dt);
    this.stateT += dt;
    const p = this.player;
    const toP = new THREE.Vector3(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z);
    const dist = toP.length();
    const ang = Math.atan2(toP.x, toP.z);
    this.weakExposed -= dt;
    this.postureRegenDelay -= dt;
    if (this.postureRegenDelay <= 0 && this.state !== 'broken') this.posture = Math.max(0, this.posture - this.maxPosture * 0.04 * dt);
    const ph = this.phaseDef();
    switch (this.state) {
      case 'intro':
        this.facing = dampAngle(this.facing, ang, 3, dt);
        this.anim = { kind: 'cast', t0: 0, t1: 3 };
        if (this.stateT > 0.6 && this.stateT - dt <= 0.6) { audio.play('roar'); this.game.combat.shake(1); this.game.vfx.shockwave(this.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 12, this.def.color, 1); }
        if (this.stateT > 4) this.setState('idle');
        break;
      case 'idle': {
        this.idleT -= dt;
        this.facing = dampAngle(this.facing, ang, 4, dt);
        const want = this.def.id === 'aldric' ? 3 : 5 + this.radius;
        if (dist > want) { const d = toP.normalize(); this.vel.x = damp(this.vel.x, d.x * ph.speed, 4, dt); this.vel.z = damp(this.vel.z, d.z * ph.speed, 4, dt); }
        else { this.vel.x = damp(this.vel.x, 0, 6, dt); this.vel.z = damp(this.vel.z, 0, 6, dt); }
        this.anim = { kind: 'idle', t0: 0, t1: 0 };
        // counter-attack when player spams hits
        const now = this.game.time;
        this.recentHits = this.recentHits.filter((h) => now - h < 1.6);
        if (this.recentHits.length >= 7) { this.recentHits = []; this.startPattern('nova', true); break; }
        if (this.idleT <= 0) this.startPattern(this.choosePattern(dist));
        break;
      }
      case 'pattern': {
        this.patT += dt;
        for (const s of this.script) if (!s.done && this.patT >= s.at) { s.done = true; s.fn(); }
        this.vel.x = damp(this.vel.x, 0, 3, dt); this.vel.z = damp(this.vel.z, 0, 3, dt);
        if (this.anim.kind === 'swing' && this.patT < this.anim.t0) this.facing = dampAngle(this.facing, ang, 5, dt);
        if (this.patT >= this.patDur) { this.setState('idle'); this.idleT = (1.4 + Math.random()) / ph.aggression; this.pat = null; }
        break;
      }
      case 'broken':
        this.brokenT -= dt; this.vel.set(0, this.vel.y, 0);
        this.weakExposed = 0.2;
        if (this.brokenT <= 0) { this.posture = 0; this.setState('idle'); this.idleT = 0.5; }
        break;
      case 'transition':
        this.vel.set(0, this.vel.y, 0);
        this.anim = { kind: 'cast', t0: 0, t1: 2 };
        this.invuln = 0.2;
        if (this.stateT > 2.2) { this.setState('idle'); this.idleT = 0.3; }
        break;
      case 'dead':
        this.vel.set(0, 0, 0);
        if (Math.random() < 0.6) this.game.vfx.emit(this.center().add(new THREE.Vector3((Math.random() - 0.5) * this.radius * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * this.radius * 3)), 3, this.def.color, { speed: 3, up: 3, life: 1, size: 0.6, grav: -2 });
        if (this.stateT > 4) this.root.position.y = this.pos.y - (this.stateT - 4) * 2;
        break;
    }
    // physics
    this.vel.y -= 24 * dt;
    this.pos.addScaledVector(this.vel, dt);
    // keep inside arena
    const off = this.pos.clone().sub(this.arenaCenter).setY(0);
    if (off.length() > this.arenaR) { off.setLength(this.arenaR); this.pos.x = this.arenaCenter.x + off.x; this.pos.z = this.arenaCenter.z + off.z; }
    const gh = this.game.env.ground(this.pos.x, this.pos.z, this.pos.y + 3);
    if (this.pos.y <= gh) { this.pos.y = gh; this.vel.y = 0; this.grounded = true; } else this.grounded = false;
    // push player out of boss body
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const d2 = dx * dx + dz * dz; const rr = this.radius + p.radius;
    if (d2 < rr * rr && d2 > 1e-5 && this.state !== 'dead') { const d = Math.sqrt(d2); p.pos.x = this.pos.x + dx / d * rr; p.pos.z = this.pos.z + dz / d * rr; }
    if (this.state !== 'dead') this.root.position.copy(this.pos);
    this.root.position.y += (this.def.hover ?? 0) * this.def.scale * (0.5 + Math.sin(t * 2) * 0.1);
    this.root.rotation.y = this.facing;
    // weak point visual
    const exposed = this.weakExposed > 0;
    this.weak.scale.setScalar(damp(this.weak.scale.x, exposed ? 1.6 + Math.sin(t * 12) * 0.25 : 0.5, 8, dt));
    this.animate(dt, t);
  }
  private choosePattern(dist: number): PatternId {
    const pats = this.phaseDef().patterns.filter((p) => p !== this.lastPat);
    const near = pats.filter((p) => ['swipe', 'combo', 'slam', 'nova', 'quick'].includes(p));
    const far = pats.filter((p) => !['swipe', 'combo', 'quick'].includes(p));
    const pool = dist < 6 + this.radius && near.length ? (Math.random() < 0.7 ? near : pats) : far.length ? far : pats;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  /** Build scripted attack timeline. */
  startPattern(id: PatternId, counter = false) {
    this.setState('pattern'); this.pat = id; this.lastPat = id; this.patT = 0; this.script = [];
    const g = this.game, c = g.combat, p = this.player;
    const S = this.def.scale;
    const fwd = () => new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    const col = this.def.color, el = this.def.element ?? null;
    const dmgHit = (targets: Actor[], mult: number, from: THREE.Vector3, o: Partial<HitInfo> = {}) => {
      for (const tg of targets) c.applyHit(tg, { dmg: this.atk * mult, posture: 30, knock: 3, dir: tg.pos.clone().sub(from).setY(0).normalize(), source: this, heavy: true, element: el, ...o });
    };
    const at = (time: number, fn: () => void) => this.script.push({ at: time, fn });
    const speedMul = 1 / Math.max(0.8, this.phaseDef().aggression);
    const sw = (a0: number, a1: number, tilt: number, h = 1.3): Swing => ({ a0: a0 * D, a1: a1 * D, tilt: tilt * D, h, hand: 'R' });
    const fx = (pos: THREE.Vector3, r: number) => { g.vfx.shockwave(pos.clone().setY(g.env.ground(pos.x, pos.z, pos.y + 3) + 0.2), r, col, 0.5); g.vfx.emit(pos, 20, col, { speed: 6, up: 4, life: 0.6, size: 0.4 }); };
    switch (id) {
      case 'swipe': case 'quick': {
        const w = id === 'quick' ? 0.45 : 0.9 * speedMul;
        const len = 3.2 + S * 1.3;
        at(0.05, () => c.telegraph({ shape: 'cone', pos: this.pos.clone(), len, arc: 150 * D, dir: this.facing, delay: w, onTrigger: (t) => { dmgHit(t, id === 'quick' ? 0.9 : 1.2, this.pos); audio.play('swingHeavy'); g.combat.shake(0.4); } }));
        this.anim = { kind: 'swing', sw: [sw(120, -110, 10)], t0: w, t1: w + 0.25 };
        this.patDur = w + 0.9;
        if (id === 'quick') { at(w + 0.35, () => c.telegraph({ shape: 'cone', pos: this.pos.clone(), len, arc: 150 * D, dir: this.facing, delay: 0.4, onTrigger: (t) => { dmgHit(t, 0.9, this.pos); audio.play('swingHeavy'); } })); this.patDur = w + 1.2; this.anim.sw!.push(sw(-110, 120, -10)); this.anim.t1 = w + 0.8; }
        break;
      }
      case 'combo': {
        const n = 3, w = 0.75 * speedMul, gap = 0.55 * speedMul;
        const sws = [sw(120, -110, 10), sw(-110, 120, -20), sw(150, -40, 88, 1.5)];
        for (let i = 0; i < n; i++) {
          at(i * gap, () => {
            const f = this.facing; const pp = this.pos.clone();
            if (i < 2) c.telegraph({ shape: 'cone', pos: pp, len: 3 + S * 1.3, arc: 140 * D, dir: f, delay: w, onTrigger: (t) => { dmgHit(t, 1, pp); audio.play('swingHeavy'); } });
            else { const tp = pp.clone().addScaledVector(fwd(), 2.5 * S * 0.6); c.telegraph({ shape: 'rect', pos: pp, w: 2.5 + S * 0.4, len: 4 + S * 1.6, dir: f, delay: w, onTrigger: (t) => { dmgHit(t, 1.6, tp); fx(tp, 4); audio.play('slam'); g.combat.shake(0.8); } }); }
          });
        }
        this.anim = { kind: 'swing', sw: sws, t0: w, t1: w + gap * (n - 1) + 0.2 };
        this.patDur = w + gap * n + 0.8;
        break;
      }
      case 'slam': {
        const w = 1.2 * speedMul;
        const tp = this.pos.clone().addScaledVector(fwd(), 1.5 * S);
        const r = 2.5 + S;
        at(0, () => c.telegraph({ shape: 'circle', pos: tp, r, delay: w, onTrigger: (t) => { dmgHit(t, 1.8, tp, { unblockable: true }); fx(tp, r * 1.3); g.combat.shake(1.2); audio.play('slam'); this.weakExposed = 3.5; } }));
        this.anim = { kind: 'slam', sw: [sw(160, -40, 89, 1.6)], t0: w, t1: w + 0.2 };
        this.patDur = w + 1.6;
        break;
      }
      case 'spikes': {
        const n = 9, w = 0.8;
        const dir = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        for (let i = 0; i < n; i++) at(0.2 + i * 0.12, () => {
          const pp = this.pos.clone().add(new THREE.Vector3(Math.sin(dir) * (3 + i * 2.6), 0, Math.cos(dir) * (3 + i * 2.6)));
          c.telegraph({ shape: 'circle', pos: pp, r: 1.8, delay: w, onTrigger: (t) => { dmgHit(t, 1.1, pp, { unblockable: true }); g.vfx.pillar(pp, 4, 0.9, col, 0.5); g.vfx.emit(pp, 10, col, { speed: 4, up: 6, life: 0.6 }); audio.play('trap', 0.5); } });
        });
        this.anim = { kind: 'slam', sw: [sw(150, -40, 89, 1.6)], t0: 0.3, t1: 0.5 };
        this.patDur = 0.3 + n * 0.12 + w + 0.6;
        break;
      }
      case 'rain': {
        const n = 10 + this.phase * 4;
        for (let i = 0; i < n; i++) at(0.3 + i * 0.13, () => {
          const pp = p.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12));
          if (i % 3 === 0) pp.copy(p.pos);
          c.telegraph({ shape: 'circle', pos: pp, r: 2.2, delay: 0.9, onTrigger: (t) => { dmgHit(t, 1.0, pp, { unblockable: true }); g.vfx.pillar(pp, 12, 0.8, col, 0.4); fx(pp, 2.5); } });
        });
        this.anim = { kind: 'cast', t0: 0, t1: 0.3 + n * 0.13 };
        this.patDur = 0.3 + n * 0.13 + 1.3;
        break;
      }
      case 'fan': {
        const waves = 2 + this.phase;
        for (let k = 0; k < waves; k++) at(0.6 + k * 0.55, () => {
          const n = 7; const base = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) + (k % 2) * 0.12;
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.22;
            c.spawnProjectile({ pos: this.center().add(new THREE.Vector3(Math.sin(a) * this.radius, -this.height * 0.15, Math.cos(a) * this.radius)), vel: new THREE.Vector3(Math.sin(a) * 15, 0, Math.cos(a) * 15), team: 'enemy', color: col, size: 0.45, shape: 'orb', life: 3.5, radius: 0.6, hit: { dmg: this.atk * 0.7, posture: 10, knock: 1.5, source: this, element: el } });
          }
          audio.play('magic', 0.8, 0.7);
        });
        this.anim = { kind: 'cast', t0: 0, t1: 0.6 + waves * 0.55 };
        this.patDur = 0.8 + waves * 0.55 + 0.6;
        break;
      }
      case 'charge': {
        const w = 1.0 * speedMul;
        const dir = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        this.facing = dir;
        const len = 26;
        at(0, () => c.telegraph({ shape: 'rect', pos: this.pos.clone(), w: this.radius * 2 + 1.5, len, dir, delay: w, onTrigger: () => { } }));
        at(w, () => { this.vel.set(Math.sin(dir) * 40, 0, Math.cos(dir) * 40); audio.play('roar', 0.5); (this as any).charging = 0.6; });
        for (let i = 0; i < 6; i++) at(w + i * 0.1, () => { const tg = c.actors.filter((a) => a.team !== 'enemy' && !a.dead && a.pos.distanceTo(this.pos) < this.radius + 1.6); dmgHit(tg, 1.4, this.pos, { unblockable: true }); g.vfx.emit(this.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 6, col, { speed: 3, life: 0.5, size: 0.5 }); });
        at(w + 0.65, () => this.vel.set(0, 0, 0));
        this.anim = { kind: 'charge', t0: w, t1: w + 0.6 };
        this.patDur = w + 1.5;
        break;
      }
      case 'summon': {
        const n = 2 + this.phase;
        at(0.8, () => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const sp = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 7, 0, Math.sin(a) * 7)); g.vfx.pillar(sp, 6, 1.2, col, 0.7); g.spawnEnemy(this.def.summon ?? 'thornling', sp, Math.max(1, Math.round(this.game.data.level * 0.9))); } audio.play('magic', 1, 0.5); });
        this.anim = { kind: 'cast', t0: 0, t1: 1.2 };
        this.patDur = 2.2;
        break;
      }
      case 'beam': {
        const n = 10; const start = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - 1.2; const sweepDir = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) at(0.4 + i * 0.12, () => {
          const a = start + sweepDir * i * 0.26; const pp = this.pos.clone();
          c.telegraph({ shape: 'rect', pos: pp, w: 2.2, len: 30, dir: a, delay: 0.75, onTrigger: (t) => { dmgHit(t, 0.9, pp, { unblockable: true, heavy: false }); const end = pp.clone().add(new THREE.Vector3(Math.sin(a) * 30, 0, Math.cos(a) * 30)); for (let k = 0; k < 6; k++) g.vfx.emit(pp.clone().lerp(end, k / 6).add(new THREE.Vector3(0, 1, 0)), 3, col, { speed: 3, life: 0.4, size: 0.6 }); } });
        });
        this.anim = { kind: 'cast', t0: 0, t1: 0.4 + n * 0.12 + 0.75 };
        this.patDur = 0.4 + n * 0.12 + 1.4;
        break;
      }
      case 'leap': {
        const tp = p.pos.clone(); const r = 3 + S * 0.8; const w = 1.3;
        at(0, () => c.telegraph({ shape: 'circle', pos: tp, r, delay: w, onTrigger: (t) => { dmgHit(t, 2, tp, { unblockable: true }); fx(tp, r * 1.4); g.combat.shake(1.3); audio.play('slam'); this.weakExposed = 3; } }));
        at(0.3, () => { const flight = w - 0.3; this.vel.set((tp.x - this.pos.x) / flight, 12, (tp.z - this.pos.z) / flight); this.facing = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z); audio.play('jump', 1, 0.5); });
        at(w, () => { this.pos.x = tp.x; this.pos.z = tp.z; this.vel.set(0, -10, 0); });
        this.anim = { kind: 'slam', sw: [sw(160, -40, 89, 1.6)], t0: w - 0.1, t1: w + 0.1 };
        this.patDur = w + 1.4;
        break;
      }
      case 'nova': {
        const w = counter ? 0.55 : 1.4;
        const r = 5 + S * 1.2;
        at(0, () => c.telegraph({ shape: 'circle', pos: this.pos.clone(), r, delay: w, onTrigger: (t) => { dmgHit(t, counter ? 1.2 : 2, this.pos, { unblockable: true, knock: 6 }); fx(this.pos, r * 1.2); g.vfx.pillar(this.pos, 14, r * 0.5, col, 0.6); g.combat.shake(1); audio.play('slam'); } }));
        this.anim = { kind: 'cast', t0: 0, t1: w };
        this.patDur = w + 1.1;
        break;
      }
      case 'ring': {
        for (let k = 0; k < 3; k++) at(k * 0.6, () => {
          const rr = 6 + k * 5; const n = Math.round(rr * 1.2);
          for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + k; const pp = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr)); c.telegraph({ shape: 'circle', pos: pp, r: 1.9, delay: 0.9, onTrigger: (t) => { dmgHit(t, 1, pp, { unblockable: true }); g.vfx.pillar(pp, 5, 0.7, col, 0.35); } }); }
          audio.play('magic', 0.6, 0.6);
        });
        this.anim = { kind: 'cast', t0: 0, t1: 2 };
        this.patDur = 3;
        break;
      }
      case 'orbit': {
        for (let i = 0; i < 8; i++) at(0.3 + i * 0.15, () => {
          const a = (i / 8) * Math.PI * 2;
          c.spawnProjectile({ pos: this.center().add(new THREE.Vector3(Math.cos(a) * 2, 1, Math.sin(a) * 2)), vel: new THREE.Vector3(Math.cos(a) * 4, 6, Math.sin(a) * 4), team: 'enemy', homing: p, color: col, size: 0.4, shape: 'blade', life: 4, radius: 0.5, hit: { dmg: this.atk * 0.6, posture: 10, knock: 1, source: this, element: el } });
          audio.play('magic', 0.4, 1.3);
        });
        this.anim = { kind: 'cast', t0: 0, t1: 1.6 };
        this.patDur = 2.4;
        break;
      }
      case 'teleport': {
        at(0.3, () => { g.vfx.emit(this.center(), 40, col, { speed: 6, life: 0.6, size: 0.5 }); this.root.visible = false; audio.play('teleport', 0.7); });
        at(0.8, () => {
          const a = Math.random() * Math.PI * 2; const d = 4 + this.radius;
          this.pos.set(p.pos.x + Math.cos(a) * d, p.pos.y, p.pos.z + Math.sin(a) * d);
          this.facing = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
          this.root.visible = true; g.vfx.emit(this.center(), 40, col, { speed: 6, life: 0.6, size: 0.5 });
          const pp = this.pos.clone();
          c.telegraph({ shape: 'cone', pos: pp, len: 4 + S * 1.3, arc: 160 * D, dir: this.facing, delay: 0.6, onTrigger: (t) => { dmgHit(t, 1.3, pp); audio.play('swingHeavy'); } });
        });
        this.anim = { kind: 'swing', sw: [sw(120, -110, 10)], t0: 1.4, t1: 1.6 };
        this.patDur = 2.3;
        break;
      }
    }
  }
  onParried() { this.posture += this.maxPosture * 0.12; this.postureRegenDelay = 3; if (this.posture >= this.maxPosture) this.breakPosture(); }
  breakPosture() { this.posture = this.maxPosture; this.brokenT = 5; this.setState('broken'); this.script = []; audio.play('break'); events.emit('toast', 'POSTURA QUEBRADA! Ataque o ponto fraco!'); this.game.data.count('postureBreaks'); }
  takeHit(h: HitInfo): HitResult {
    if (this.dead || this.state === 'intro' || this.state === 'transition') return 'immune';
    if (!this.root.visible) return 'dodged';
    // Aldric (human) dodges/blocks sometimes
    if (this.def.id === 'aldric' && this.state === 'idle' && Math.random() < 0.3 && !h.skill) {
      if (Math.random() < 0.5) return 'blocked';
      const a = Math.random() * Math.PI * 2; this.pos.add(new THREE.Vector3(Math.cos(a) * 3, 0, Math.sin(a) * 3)); this.game.vfx.emit(this.center(), 20, this.def.color, { speed: 4, life: 0.4 }); return 'dodged';
    }
    this.recentHits.push(this.game.time);
    let dmg = h.dmg * (100 / (100 + this.defense * 2));
    let post = h.posture;
    const weak = this.weakExposed > 0 && h.pos ? h.pos.distanceTo(this.weak.getWorldPosition(new THREE.Vector3())) < 2.5 + this.def.scale * 0.6 || this.state === 'broken' : false;
    if (weak) { dmg *= 1.6; post *= 2.5; h.weakpoint = true; }
    if (this.state === 'broken') { dmg *= 1.5; h.crit = true; }
    h.dmg = dmg;
    this.hp -= dmg; this.flash = 1;
    if (this.state !== 'broken') { this.posture += post * 0.5; this.postureRegenDelay = 2.5; }
    if (h.element === 'flame') { this.burn = 3; this.burnDps = dmg * 0.06; }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.setState('dead'); this.script = []; audio.play('roar'); return 'killed'; }
    // phase change
    const next = this.def.phases[this.phase + 1];
    if (next && this.hp / this.maxHp <= next.hp) {
      this.phase++; this.setState('transition'); this.script = [];
      events.emit('bossPhase', this, next.line);
      audio.play('roar'); this.game.combat.shake(1.2); this.game.combat.slowmo(0.3, 0.8);
      this.game.vfx.shockwave(this.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 14, this.def.color, 1);
      this.game.vfx.pillar(this.pos, 20, this.radius * 1.5, this.def.color, 1.2);
      this.posture = 0;
      return 'hit';
    }
    if (this.posture >= this.maxPosture && this.state !== 'broken') { this.breakPosture(); return 'broken'; }
    return 'hit';
  }
  onDotDeath() { this.hp = 1; }
  private animate(dt: number, t: number) {
    const rig = this.rig;
    const hs = Math.hypot(this.vel.x, this.vel.z) / this.def.scale * 1.8;
    let ls: LocoState = hs > 0.3 ? 'move' : 'idle';
    rig.armR.active = false; rig.armL.active = false; rig.twist = 0; rig.lean = 0;
    const a = this.anim;
    if (this.state === 'dead') ls = 'kneel';
    else if (this.state === 'broken') ls = 'broken';
    else if (this.state === 'intro' || this.state === 'transition' || (this.state === 'pattern' && a.kind === 'cast')) {
      ls = 'cast';
      rig.armR.active = true; rig.armR.pos.set(-0.3, 1.9 + Math.sin(t * 4) * 0.05, 0.25); rig.armR.blade.set(-0.2, 1, 0.2).normalize();
    } else if (this.state === 'pattern' && (a.kind === 'swing' || a.kind === 'slam') && a.sw) {
      const pt = this.patT;
      const n = a.sw.length;
      let idx = 0, pr = 0;
      if (pt >= a.t0) { const k = clamp((pt - a.t0) / Math.max(0.05, a.t1 - a.t0) * n, 0, n - 0.001); idx = Math.floor(k); pr = k - idx; if (pt > a.t1) pr = 1; }
      const sw = a.sw[idx];
      const ang = pt < a.t0 ? sw.a0 + 0.3 * Math.sign(sw.a0) * Math.min(1, pt / a.t0) : sw.a0 + (sw.a1 - sw.a0) * (1 - Math.pow(1 - pr, 2));
      swingPoint(sw, ang, rig.armR.pos, rig.armR.blade);
      rig.armR.active = true;
      if (this.weapon2 || this.def.weapon === 'great' || this.def.weapon === 'greataxe' || this.def.weapon === 'scythe') { rig.armL.active = true; if (this.weapon2) { rig.armL.pos.set(-rig.armR.pos.x, rig.armR.pos.y, rig.armR.pos.z); rig.armL.blade.set(-rig.armR.blade.x, rig.armR.blade.y, rig.armR.blade.z); } else { rig.armL.pos.copy(rig.armR.pos).addScaledVector(rig.armR.blade, -0.15); rig.armL.blade.copy(rig.armR.blade); } }
      rig.twist = -Math.sin(ang) * Math.cos(sw.tilt) * 0.5;
      rig.lean = a.kind === 'slam' && pt > a.t0 ? 0.4 : 0;
      ls = 'block';
    } else if (this.state === 'pattern' && a.kind === 'charge') { ls = 'move'; rig.lean = 0.5; }
    else { rig.armR.active = true; rig.armR.pos.set(-0.3, 1.0, 0.3); rig.armR.blade.set(-0.1, -0.2, 1).normalize(); }
    rig.pose(dt, ls, hs * 2, t, 0);
    rig.apply(dt, 10, hs, t);
    // wings flap
    rig.chest.children.forEach((c) => { if ((c as any).isWing) c.rotation.y = (c as any).isWing * (0.3 + Math.sin(t * 3) * 0.25); });
    rig.root.scale.setScalar(this.def.scale * (1 + this.flash * 0.015));
  }
  dispose() { this.root.removeFromParent(); }
}
