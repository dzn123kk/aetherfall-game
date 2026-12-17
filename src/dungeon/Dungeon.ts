import * as THREE from 'three';
import type { Game } from '../game/Game';
import { RNG, hashStr } from '../core/math';
import { toon, glow } from '../world/Materials';
import { Actor, HitInfo, HitResult } from '../combat/Combat';
import { audio } from '../audio/Audio';
import { events } from '../core/Events';
import { Box } from '../core/Physics';
import { Enemy } from '../entities/Enemy';
import { Boss } from '../entities/Boss';

export interface DungeonTheme { floor: number; wall: number; trim: number; light: number; fog: number; accent: number; pillar: 'round' | 'square' | 'crystal' | 'none'; deco: 'vines' | 'crystals' | 'bars' | 'banners' | 'gold' | 'abyss' }
export interface DungeonDef { id: string; name: string; subtitle: string; theme: DungeonTheme; enemies: string[]; miniboss: string; boss: string; level: number; heart?: string; sigil?: string; bossWeapon?: { type: 'katana' | 'dual' | 'long' | 'great'; name: string; perk: string }; music: string; rooms: string[] }
export const DUNGEONS: Record<string, DungeonDef> = {
  temple: { id: 'temple', name: 'Templo de Verdância', subtitle: 'Templo Abandonado', theme: { floor: 0x5a6a4a, wall: 0x7a806a, trim: 0x4a8a3a, light: 0x9aff7a, fog: 0x0e1a10, accent: 0x80ff40, pillar: 'round', deco: 'vines' }, enemies: ['thornling', 'temple_guard', 'vale_wolf'], miniboss: 'brute', boss: 'grovewarden', level: 7, heart: 'heart_life', sigil: 'sigil_grove', bossWeapon: { type: 'long', name: 'Espinho do Guardião', perk: 'lifeleaf' }, music: 'dungeon', rooms: ['entrance', 'combat', 'puzzle:plates', 'trap', 'combat', 'miniboss', 'boss'] },
  crystal: { id: 'crystal', name: 'Cavernas Cristalinas', subtitle: 'Caverna Cristalina', theme: { floor: 0x3a4a5a, wall: 0x4a5a70, trim: 0x60e0ff, light: 0x7ae8ff, fog: 0x08121c, accent: 0x60e0ff, pillar: 'crystal', deco: 'crystals' }, enemies: ['frost_wolf', 'ice_wraith', 'rime_knight'], miniboss: 'crystal_golem', boss: 'hrimvald', level: 15, heart: 'heart_frost', sigil: 'sigil_frost', bossWeapon: { type: 'great', name: 'Fúria Hibernal', perk: 'frostnova' }, music: 'dungeon', rooms: ['entrance', 'combat', 'trap', 'puzzle:braziers', 'combat', 'miniboss', 'combat', 'boss'] },
  prison: { id: 'prison', name: 'Prisão de Khar', subtitle: 'Prisão Subterrânea', theme: { floor: 0x8a6a4a, wall: 0x9a7a5a, trim: 0x5a4a3a, light: 0xffa050, fog: 0x1a0f08, accent: 0xff8020, pillar: 'square', deco: 'bars' }, enemies: ['sand_raider', 'dune_archer', 'scarab'], miniboss: 'jailer', boss: 'colossus', level: 23, heart: 'heart_flame', sigil: 'sigil_sun', bossWeapon: { type: 'dual', name: 'Presas de Bronze Solar', perk: 'sunfire' }, music: 'dungeon', rooms: ['entrance', 'trap', 'combat', 'puzzle:levers', 'combat', 'trap', 'miniboss', 'boss'] },
  castle: { id: 'castle', name: 'Castelo de Duskhollow', subtitle: 'Castelo Amaldiçoado', theme: { floor: 0x3a3040, wall: 0x4a4050, trim: 0x8a2a3a, light: 0xc060ff, fog: 0x0c0810, accent: 0xc040ff, pillar: 'square', deco: 'banners' }, enemies: ['hollow_soldier', 'bog_witch', 'grave_hound', 'cursed_knight'], miniboss: 'hollow_knight', boss: 'morwen', level: 31, heart: 'heart_shadow', sigil: 'sigil_hollow', bossWeapon: { type: 'katana', name: 'Lamento da Rainha', perk: 'shadowstep' }, music: 'dungeon', rooms: ['entrance', 'combat', 'puzzle:braziers', 'trap', 'combat', 'puzzle:plates', 'miniboss', 'combat', 'boss'] },
  sanctuary: { id: 'sanctuary', name: 'Santuário da Primeira Luz', subtitle: 'Santuário Ancestral', theme: { floor: 0xe8e0d0, wall: 0xf0e8d8, trim: 0xd8b050, light: 0xfff0c0, fog: 0x1a1810, accent: 0x40e0ff, pillar: 'round', deco: 'gold' }, enemies: ['sentinel', 'sky_archer', 'aether_wisp'], miniboss: 'ruin_guardian', boss: 'aurelion', level: 39, heart: 'heart_light', sigil: 'sigil_light', bossWeapon: { type: 'long', name: 'Aurora Final', perk: 'radiant' }, music: 'dungeon', rooms: ['entrance', 'combat', 'puzzle:levers', 'trap', 'combat', 'puzzle:plates', 'miniboss', 'trap', 'boss'] },
  spire: { id: 'spire', name: 'A Espiral Partida', subtitle: 'O Coração da Corrupção', theme: { floor: 0x2a1a2a, wall: 0x3a2a3a, trim: 0xd8b050, light: 0xff3070, fog: 0x100510, accent: 0xff2050, pillar: 'crystal', deco: 'abyss' }, enemies: ['abyss_spawn', 'abyss_caster', 'cursed_knight', 'hollow_soldier'], miniboss: 'abyss_brute', boss: 'aldric', level: 44, music: 'dungeon', bossWeapon: { type: 'katana', name: 'Coração do Éter', perk: 'aetherheart' }, rooms: ['entrance', 'combat', 'trap', 'puzzle:braziers', 'combat', 'miniboss', 'combat', 'boss'] },
  arena: { id: 'arena', name: 'Arena dos Ecos', subtitle: 'Desafio de Ondas Infinitas', theme: { floor: 0x4a3a34, wall: 0x6a5a50, trim: 0xd8a040, light: 0xffc070, fog: 0x140c08, accent: 0xffa030, pillar: 'round', deco: 'banners' }, enemies: ['bandit', 'thornling', 'vale_wolf', 'temple_guard'], miniboss: 'brute', boss: 'grovewarden', level: 5, music: 'dungeon', rooms: ['entrance', 'arena'] },
  labyrinth: { id: 'labyrinth', name: 'Labirinto Abissal', subtitle: 'Labirinto Subterrâneo', theme: { floor: 0x2a2030, wall: 0x3a3040, trim: 0xff5070, light: 0xff6080, fog: 0x0a060c, accent: 0xff4060, pillar: 'square', deco: 'abyss' }, enemies: ['abyss_spawn', 'abyss_caster'], miniboss: 'abyss_brute', boss: 'grovewarden', level: 10, music: 'dungeon', rooms: [] },
};
const LAB_THEMES = ['temple', 'crystal', 'prison', 'castle', 'sanctuary'];
const LAB_BOSSES = ['grovewarden', 'hrimvald', 'colossus', 'morwen', 'aurelion'];

interface Room {
  idx: number; gx: number; gz: number; type: string; sub: string; cx: number; cz: number; half: number;
  doors: { dir: number; to: number; gate?: THREE.Mesh; box?: Box; secret?: boolean }[];
  state: 'idle' | 'active' | 'cleared'; group: THREE.Group; light?: THREE.PointLight; enemies: Enemy[]; waves: number;
  puzzle?: any; traps: Trap[]; visited: boolean; chestSpawned?: boolean; main: boolean;
}
interface Trap { kind: 'spikes' | 'pendulum' | 'flame' | 'turret'; mesh: THREE.Object3D; pos: THREE.Vector3; t: number; period: number; offset: number; dir?: number; hit: boolean; extra?: any }

/** Breakable / interactive targets hittable by the player (cracked walls, braziers). */
export class Breakable extends Actor {
  onBreak: () => void; mesh: THREE.Object3D; kind: string;
  constructor(kind: string, pos: THREE.Vector3, mesh: THREE.Object3D, hp: number, onBreak: () => void) {
    super(); this.kind = kind; this.pos.copy(pos); this.mesh = mesh; this.hp = this.maxHp = hp; this.onBreak = onBreak; this.radius = 1.2; this.height = 2.5; this.team = 'enemy'; this.name = kind;
  }
  takeHit(h: HitInfo): HitResult {
    if (this.dead) return 'immune';
    this.hp -= this.kind === 'wall' ? 1 : this.hp; this.flash = 1;
    if (this.hp <= 0) { this.dead = true; this.onBreak(); return 'killed'; }
    void h; return 'hit';
  }
}

export class Dungeon {
  def: DungeonDef; rng: RNG; rooms: Room[] = []; group = new THREE.Group();
  boxes: Box[] = [];
  breakables: Breakable[] = [];
  floor = 1; seed: number; level: number;
  boss: Boss | null = null; bossPhase2Spawned = false;
  exitPortal: THREE.Mesh | null = null;
  currentRoom = 0;
  completed = false;
  spawnPoint = new THREE.Vector3();
  lights: THREE.PointLight[] = [];
  theme: DungeonTheme;
  interactables: { pos: THREE.Vector3; r: number; label: string; act: () => void; id: string }[] = [];
  materials: Record<string, THREE.Material> = {};
  ascended = false;
  constructor(public game: Game, id: string, opts: { floor?: number; ascended?: boolean } = {}) {
    this.def = DUNGEONS[id];
    this.floor = opts.floor ?? 1;
    this.ascended = !!opts.ascended;
    const today = new Date().toISOString().slice(0, 10);
    this.seed = id === 'labyrinth' ? hashStr(today + '#' + this.floor) : hashStr(id);
    this.rng = new RNG(this.seed);
    this.theme = this.def.theme;
    this.level = this.def.level;
    if (id === 'labyrinth') {
      const th = DUNGEONS[LAB_THEMES[(this.floor - 1) % 5]].theme;
      this.theme = { ...th, deco: this.floor % 2 ? 'abyss' : th.deco, light: this.floor % 2 ? 0xff6080 : th.light };
      this.level = Math.min(60, Math.max(game.data.level, 8) + Math.floor(this.floor / 2));
    }
    if (this.ascended) this.level = Math.max(this.level, game.data.level) + 5;
    const ng = game.data.ngPlus; if (ng) this.level += ng * 10;
    this.build();
  }
  get scene() { return this.game.engine.scene; }

  private roomTypes() {
    if (this.def.id !== 'labyrinth') return this.def.rooms;
    const r = this.rng; const n = Math.min(12, 5 + Math.floor(this.floor / 3));
    const list = ['entrance'];
    const puz = ['puzzle:plates', 'puzzle:braziers', 'puzzle:levers'];
    for (let i = 1; i < n - 1; i++) list.push(r.chance(0.5) ? 'combat' : r.chance(0.5) ? 'trap' : r.pick(puz));
    list.push(this.floor % 5 === 0 ? 'boss' : this.floor % 3 === 0 ? 'miniboss' : 'exit');
    return list;
  }
  private build() {
    const types = this.roomTypes();
    const r = this.rng;
    // random walk on grid for main path
    const taken = new Set<string>();
    const path: [number, number][] = [[0, 0]]; taken.add('0,0');
    const dirs = [[0, 1], [1, 0], [-1, 0], [0, -1]];
    for (let i = 1; i < types.length; i++) {
      const [x, z] = path[i - 1];
      const opts = dirs.filter(([dx, dz]) => !taken.has(`${x + dx},${z + dz}`) && !(dz < 0 && i < 2)).sort(() => r.next() - 0.5);
      const prefer = opts.find(([, dz]) => dz === 1) && r.chance(0.5) ? opts.find(([, dz]) => dz === 1)! : opts[0];
      const [dx, dz] = prefer ?? [0, 1];
      path.push([x + dx, z + dz]); taken.add(`${x + dx},${z + dz}`);
    }
    const S = 44;
    types.forEach((t, i) => {
      const [gx, gz] = path[i];
      const [type, sub] = t.split(':');
      const half = type === 'boss' || type === 'arena' ? 19 : 12;
      this.rooms.push({ idx: i, gx, gz, type, sub: sub ?? '', cx: gx * S, cz: gz * S, half, doors: [], state: 'idle', group: new THREE.Group(), enemies: [], waves: type === 'combat' ? (r.chance(0.5) ? 2 : 1) : 1, traps: [], visited: false, main: true });
    });
    // branches: treasure + secret
    const addBranch = (type: string, secret: boolean) => {
      for (let tries = 0; tries < 30; tries++) {
        const base = this.rooms[1 + Math.floor(r.next() * (this.rooms.length - 3))];
        if (!base || !base.main) continue;
        const [dx, dz] = r.pick(dirs);
        const gx = base.gx + dx, gz = base.gz + dz;
        if (taken.has(`${gx},${gz}`)) continue;
        taken.add(`${gx},${gz}`);
        const room: Room = { idx: this.rooms.length, gx, gz, type, sub: '', cx: gx * S, cz: gz * S, half: 8, doors: [], state: 'idle', group: new THREE.Group(), enemies: [], waves: 1, traps: [], visited: false, main: false };
        this.rooms.push(room);
        this.link(base, room, secret);
        return;
      }
    };
    for (let i = 0; i < this.rooms.length - 1; i++) if (this.rooms[i].main && this.rooms[i + 1].main) this.link(this.rooms[i], this.rooms[i + 1], false);
    if (this.def.id !== 'arena') { addBranch('treasure', false); addBranch('secret', true); }
    if (this.def.id === 'labyrinth' && r.chance(0.5)) addBranch('treasure', false);
    // materials
    const th = this.theme;
    this.materials.floor = toon(th.floor, { rim: 0.1 });
    this.materials.wall = toon(th.wall, { rim: 0.2 });
    this.materials.trim = toon(th.trim, { rim: 0.4 });
    this.materials.accent = glow(th.accent, 0.9);
    for (const room of this.rooms) this.buildRoom(room);
    this.scene.add(this.group);
    this.spawnPoint.set(this.rooms[0].cx, 0, this.rooms[0].cz - 4);
  }
  private link(a: Room, b: Room, secret: boolean) {
    const dir = b.gx > a.gx ? 1 : b.gx < a.gx ? 3 : b.gz > a.gz ? 0 : 2; // 0:+z 1:+x 2:-z 3:-x
    a.doors.push({ dir, to: b.idx, secret });
    b.doors.push({ dir: (dir + 2) % 4, to: a.idx, secret });
  }
  private addBox(minX: number, maxX: number, minZ: number, maxZ: number, h: number, mat: THREE.Material, parent: THREE.Object3D, y0 = 0, collide = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, h, maxZ - minZ), mat);
    m.position.set((minX + maxX) / 2, y0 + h / 2, (minZ + maxZ) / 2);
    m.castShadow = false; m.receiveShadow = true;
    parent.add(m);
    let box: Box | undefined;
    if (collide) { box = { minX, maxX, minZ, maxZ, bottom: y0, top: y0 + h }; this.boxes.push(box); }
    return { m, box };
  }
  private buildRoom(room: Room) {
    const g = room.group; const th = this.theme; const r = this.rng;
    const { cx, cz, half } = room;
    const H = room.type === 'boss' || room.type === 'arena' ? 12 : 7;
    // floor
    const fl = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 2, 1, half * 2 + 2), this.materials.floor);
    fl.position.set(cx, -0.5, cz); fl.receiveShadow = true; g.add(fl);
    // floor tiles pattern
    const tileMat = toon(new THREE.Color(th.floor).multiplyScalar(1.15).getHex(), { rim: 0 });
    for (let i = -half + 2; i < half - 1; i += 4) for (let j = -half + 2; j < half - 1; j += 4) if ((i + j) % 8 === 0) { const t = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.05, 3.8), tileMat); t.position.set(cx + i, 0.01, cz + j); t.receiveShadow = true; g.add(t); }
    // walls with door gaps
    const W = 1.5, doorW = 3.2;
    const sides = [
      { dir: 0, x0: cx - half - W, x1: cx + half + W, z0: cz + half, z1: cz + half + W, horiz: true },
      { dir: 2, x0: cx - half - W, x1: cx + half + W, z0: cz - half - W, z1: cz - half, horiz: true },
      { dir: 1, x0: cx + half, x1: cx + half + W, z0: cz - half, z1: cz + half, horiz: false },
      { dir: 3, x0: cx - half - W, x1: cx - half, z0: cz - half, z1: cz + half, horiz: false },
    ];
    for (const s of sides) {
      const door = room.doors.find((d) => d.dir === s.dir);
      if (!door) { this.addBox(s.x0, s.x1, s.z0, s.z1, H, this.materials.wall, g); continue; }
      if (s.horiz) {
        this.addBox(s.x0, cx - doorW, s.z0, s.z1, H, this.materials.wall, g);
        this.addBox(cx + doorW, s.x1, s.z0, s.z1, H, this.materials.wall, g);
        this.addBox(cx - doorW, cx + doorW, s.z0, s.z1, H - 4.5, this.materials.wall, g, 4.5, false);
      } else {
        this.addBox(s.x0, s.x1, s.z0, cz - doorW, H, this.materials.wall, g);
        this.addBox(s.x0, s.x1, cz + doorW, s.z1, H, this.materials.wall, g);
        this.addBox(s.x0, s.x1, cz - doorW, cz + doorW, H - 4.5, this.materials.wall, g, 4.5, false);
      }
      // corridor toward neighbor (only build from lower idx side)
      const other = this.rooms[door.to];
      if (door.to > room.idx) {
        const S = 44;
        const len = S - half - other.half;
        const ccx = s.dir === 1 ? cx + half + len / 2 : s.dir === 3 ? cx - half - len / 2 : cx;
        const ccz = s.dir === 0 ? cz + half + len / 2 : s.dir === 2 ? cz - half - len / 2 : cz;
        const along = s.dir % 2 === 0;
        const cw = doorW + 0.3;
        const fl2 = new THREE.Mesh(new THREE.BoxGeometry(along ? cw * 2 : len + 3, 1, along ? len + 3 : cw * 2), this.materials.floor);
        fl2.position.set(ccx, -0.5, ccz); fl2.receiveShadow = true; g.add(fl2);
        if (along) { this.addBox(ccx - cw - W, ccx - cw, ccz - len / 2 - 1, ccz + len / 2 + 1, 5, this.materials.wall, g); this.addBox(ccx + cw, ccx + cw + W, ccz - len / 2 - 1, ccz + len / 2 + 1, 5, this.materials.wall, g); }
        else { this.addBox(ccx - len / 2 - 1, ccx + len / 2 + 1, ccz - cw - W, ccz - cw, 5, this.materials.wall, g); this.addBox(ccx - len / 2 - 1, ccx + len / 2 + 1, ccz + cw, ccz + cw + W, 5, this.materials.wall, g); }
        // torches in corridor
        const tm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), this.materials.accent); tm.position.set(ccx + (along ? cw - 0.1 : 0), 3, ccz + (along ? 0 : cw - 0.1)); g.add(tm);
        if (door.secret) {
          // cracked wall blocks the corridor
          const wm = new THREE.Mesh(new THREE.BoxGeometry(along ? cw * 2 : 1.2, 5, along ? 1.2 : cw * 2), toon(new THREE.Color(th.wall).multiplyScalar(0.85).getHex()));
          wm.position.set(ccx, 2.5, ccz); g.add(wm);
          const crack = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), glow(th.accent, 0.35)); crack.position.copy(wm.position); crack.position.y = 2; crack.rotation.y = along ? 0 : Math.PI / 2; g.add(crack);
          const box: Box = { minX: ccx - (along ? cw : 0.6), maxX: ccx + (along ? cw : 0.6), minZ: ccz - (along ? 0.6 : cw), maxZ: ccz + (along ? 0.6 : cw), bottom: 0, top: 5 };
          this.boxes.push(box);
          const br = new Breakable('wall', new THREE.Vector3(ccx, 0, ccz), wm, 4, () => {
            g.remove(wm); g.remove(crack); this.boxes.splice(this.boxes.indexOf(box), 1); this.game.colliders.removeBox(box);
            this.game.vfx.emit(new THREE.Vector3(ccx, 2, ccz), 40, th.wall, { speed: 6, life: 0.8, size: 0.5, grav: 12 });
            audio.play('slam', 0.6); audio.play('puzzle', 0.6); events.emit('toast', 'Uma passagem secreta foi revelada!'); this.game.data.count('secrets');
          });
          this.breakables.push(br);
        }
      }
      // gate (bars) at this room's door
      if (!door.secret) {
        const gate = new THREE.Group() as any as THREE.Mesh;
        const barMat = toon(0x3a3a40, { rim: 0.6 });
        for (let k = -2; k <= 2; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 6), barMat); if (s.horiz) b.position.set(k * 1.2, 2.2, 0); else b.position.set(0, 2.2, k * 1.2); gate.add(b); }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(s.horiz ? 6.4 : 0.3, 0.3, s.horiz ? 0.3 : 6.4), barMat); bar.position.y = 3.6; gate.add(bar);
        gate.position.set(s.horiz ? cx : (s.dir === 1 ? cx + half + 0.75 : cx - half - 0.75), -4.6, s.horiz ? (s.dir === 0 ? cz + half + 0.75 : cz - half - 0.75) : cz);
        g.add(gate);
        door.gate = gate;
      }
    }
    // pillars & decoration
    const deco = th.deco;
    if (room.type !== 'trap' && th.pillar !== 'none') {
      const pm = th.pillar === 'crystal' ? toon(th.accent, { emissive: th.accent, emissiveIntensity: 0.6, rim: 0.8 }) : this.materials.wall;
      const off = half - 3.5;
      for (const [px, pz] of [[-off, -off], [off, -off], [-off, off], [off, off]]) {
        let geo: THREE.BufferGeometry;
        if (th.pillar === 'round') geo = new THREE.CylinderGeometry(0.9, 1.1, H, 12);
        else if (th.pillar === 'square') geo = new THREE.BoxGeometry(1.8, H, 1.8);
        else geo = new THREE.OctahedronGeometry(1.3, 0);
        const p = new THREE.Mesh(geo, pm);
        p.position.set(cx + px, th.pillar === 'crystal' ? 1.8 : H / 2, cz + pz);
        if (th.pillar === 'crystal') p.scale.set(1, 2.4, 1);
        p.castShadow = true; g.add(p);
        this.boxes.push({ minX: cx + px - 1, maxX: cx + px + 1, minZ: cz + pz - 1, maxZ: cz + pz + 1, bottom: 0, top: H });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 2.2), this.materials.trim); cap.position.set(cx + px, 0.2, cz + pz); g.add(cap);
      }
    }
    // wall decorations
    for (let k = 0; k < 6; k++) {
      const side = k % 4; const t = (r.next() - 0.5) * (half * 1.6);
      const px = side === 1 ? cx + half - 0.1 : side === 3 ? cx - half + 0.1 : cx + t;
      const pz = side === 0 ? cz + half - 0.1 : side === 2 ? cz - half + 0.1 : cz + t;
      if (Math.abs(px - cx) < 4 && Math.abs(pz - cz) > half - 1) continue;
      if (Math.abs(pz - cz) < 4 && Math.abs(px - cx) > half - 1) continue;
      let m: THREE.Mesh;
      if (deco === 'vines') { m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4), toon(0x3a7a2a, { side: THREE.DoubleSide })); m.position.set(px, 4, pz); }
      else if (deco === 'crystals' || deco === 'abyss') { m = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), glow(th.accent, 0.9)); m.scale.set(0.6, 2, 0.6); m.position.set(px, 1 + r.next() * 3, pz); }
      else if (deco === 'bars') { m = new THREE.Mesh(new THREE.BoxGeometry(side % 2 ? 0.2 : 3, 3.5, side % 2 ? 3 : 0.2), toon(0x2a2a2a)); m.position.set(px, 1.75, pz); }
      else if (deco === 'banners') { m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.6), toon(0x7a1a2a, { side: THREE.DoubleSide, rim: 0.3 })); m.position.set(px, 4.2, pz); }
      else { m = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 6, 18), toon(0xd8b050, { emissive: 0x806020, emissiveIntensity: 0.5 })); m.position.set(px, 4, pz); }
      m.rotation.y = side % 2 ? Math.PI / 2 : 0;
      g.add(m);
    }
    // light
    const light = new THREE.PointLight(th.light, room.type === 'boss' ? 260 : 140, room.type === 'boss' ? 60 : 36, 1.6);
    light.position.set(cx, H - 1.5, cz);
    room.light = light; g.add(light); this.lights.push(light);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), glow(th.light, 1)); orb.position.copy(light.position); g.add(orb);
    // room content
    switch (room.type) {
      case 'trap': this.buildTraps(room); break;
      case 'puzzle': this.buildPuzzle(room); break;
      case 'treasure': room.chestSpawned = true; this.game.spawnChest(new THREE.Vector3(cx, 0, cz), this.def.id === 'labyrinth' ? 2 : 1, `d_${this.def.id}_${this.floor}_t${room.idx}`, this.level, this.def.id !== 'labyrinth' && this.def.id !== 'spire' ? undefined : undefined); room.state = 'cleared'; break;
      case 'secret': room.chestSpawned = true; this.game.spawnChest(new THREE.Vector3(cx, 0, cz), 3, `d_${this.def.id}_${this.floor}_s${room.idx}`, this.level); room.state = 'cleared'; this.game.spawnShard(new THREE.Vector3(cx + 3, 1.2, cz), `shard_${this.def.id}_${this.floor === 1 || this.def.id !== 'labyrinth' ? 'x' : this.floor}`); break;
      case 'entrance': room.state = 'cleared'; this.buildExitPortal(new THREE.Vector3(cx, 0, cz - half + 3), true); break;
      case 'exit': room.state = 'idle'; break;
      case 'arena':
      case 'boss': {
        const ring = new THREE.Mesh(new THREE.RingGeometry(half - 3, half - 2.5, 64), glow(th.accent, 0.5)); ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.05, cz); g.add(ring);
        break;
      }
    }
    this.group.add(g);
  }
  private buildTraps(room: Room) {
    const r = this.rng; const { cx, cz, half } = room;
    const kinds: Trap['kind'][] = ['spikes', 'pendulum', 'flame', 'turret'];
    const pick = [r.pick(kinds), r.pick(kinds)];
    const spikeMat = toon(0xc8c8d0, { rim: 0.8 });
    // spike field grid
    if (pick.includes('spikes')) {
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if ((i + j) % 2 !== 0) continue;
        const tile = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 3.6), toon(0x4a4a4a)); tile.add(base);
        const sp = new THREE.Group(); sp.name = 'sp';
        for (let a = 0; a < 9; a++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.2, 5), spikeMat); c.position.set((a % 3 - 1) * 1.1, 0.6, (Math.floor(a / 3) - 1) * 1.1); sp.add(c); }
        sp.position.y = -1.3; tile.add(sp);
        const warn = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), glow(0xff4020, 0.0)); warn.rotation.x = -Math.PI / 2; warn.position.y = 0.07; warn.name = 'warn'; tile.add(warn);
        tile.position.set(cx + i * 4, 0, cz + j * 4);
        room.group.add(tile);
        room.traps.push({ kind: 'spikes', mesh: tile, pos: tile.position.clone(), t: 0, period: 3.2, offset: ((i + 2) * 0.35 + (j + 2) * 0.2) % 3.2, hit: false });
      }
    }
    if (pick.includes('pendulum')) {
      for (const off of [-6, 6]) {
        const piv = new THREE.Group(); piv.position.set(cx + off, 7.5, cz);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 5), toon(0x5a5a5a)); arm.position.y = -3; piv.add(arm);
        const blade = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.12, 20, 1, false, 0, Math.PI), toon(0xd8d8e0, { rim: 0.9 })); blade.rotation.set(Math.PI / 2, 0, Math.PI / 2); blade.position.y = -6; piv.add(blade);
        room.group.add(piv);
        room.traps.push({ kind: 'pendulum', mesh: piv, pos: piv.position.clone(), t: 0, period: 2.6, offset: off > 0 ? 1.3 : 0, hit: false });
      }
    }
    if (pick.includes('flame')) {
      for (const [dz, dir] of [[-5, 1], [5, 3]] as [number, number][]) {
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 1, 8), toon(0x3a3a3a)); nozzle.rotation.z = Math.PI / 2;
        const x = dir === 1 ? cx - half + 0.6 : cx + half - 0.6;
        nozzle.position.set(x, 1.2, cz + dz); room.group.add(nozzle);
        room.traps.push({ kind: 'flame', mesh: nozzle, pos: nozzle.position.clone(), t: 0, period: 3.5, offset: dir === 1 ? 0 : 1.75, dir, hit: false });
      }
    }
    if (pick.includes('turret')) {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.6, 8), toon(0x6a5a4a)); tur.position.set(cx, 0.8, cz + half - 1.5); room.group.add(tur);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.25), glow(0xff4020)); eye.position.set(0, 0.4, -0.6); tur.add(eye);
      this.boxes.push({ minX: cx - 0.8, maxX: cx + 0.8, minZ: cz + half - 2.3, maxZ: cz + half - 0.7, bottom: 0, top: 1.6 });
      room.traps.push({ kind: 'turret', mesh: tur, pos: tur.position.clone(), t: 0, period: 1.6, offset: 0, hit: false });
    }
    // reward chest at far side
    this.game.spawnChest(new THREE.Vector3(cx + half - 3, 0, cz + half - 3), 1, `d_${this.def.id}_${this.floor}_tr${room.idx}`, this.level);
  }
  private buildPuzzle(room: Room) {
    const { cx, cz } = room; const r = this.rng; const th = this.theme;
    const kind = room.sub || 'plates';
    if (kind === 'plates') {
      const n = 4; const order = [0, 1, 2, 3].sort(() => r.next() - 0.5);
      const plates: THREE.Mesh[] = [];
      const pos = [[-6, -4], [6, -4], [-6, 5], [6, 5]];
      for (let i = 0; i < n; i++) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.25, 16), toon(0x6a6a70, { rim: 0.4 }));
        p.position.set(cx + pos[i][0], 0.12, cz + pos[i][1]); room.group.add(p); plates.push(p);
        // glyph pillar showing order number
        const glyphs = ['I', 'II', 'III', 'IV'];
        const cv = document.createElement('canvas'); cv.width = cv.height = 64; const ctx = cv.getContext('2d')!;
        ctx.fillStyle = '#' + new THREE.Color(th.accent).getHexString(); ctx.font = 'bold 40px serif'; ctx.textAlign = 'center'; ctx.fillText(glyphs[order.indexOf(i)], 32, 46);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
        sp.position.set(cx + pos[i][0], 2.6, cz + pos[i][1]); sp.scale.setScalar(1.4); room.group.add(sp);
      }
      room.puzzle = { kind, order, plates, step: 0, onPlate: -1, solved: false };
    } else if (kind === 'braziers') {
      const pos = [[-7, -7], [7, -7], [-7, 7], [7, 7]];
      const braz: Breakable[] = [];
      room.puzzle = { kind, braz, lit: 0, timer: 0, solved: false, flames: [] as THREE.Mesh[] };
      pos.forEach(([dx, dz], i) => {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.5, 1.4, 10), toon(0x4a3a2a, { rim: 0.5 })); bowl.position.set(cx + dx * 0.75, 0.7, cz + dz * 0.75); room.group.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 8), glow(th.accent, 0.95)); flame.position.set(bowl.position.x, 2, bowl.position.z); flame.visible = false; room.group.add(flame);
        room.puzzle.flames.push(flame);
        const b = new Breakable('brazier', bowl.position.clone().setY(0), bowl, 1, () => {
          flame.visible = true; room.puzzle.lit++; audio.play('fire', 0.6); this.game.vfx.emit(flame.position, 20, th.accent, { speed: 3, life: 0.6 });
          if (room.puzzle.lit === 1) { room.puzzle.timer = 14; events.emit('toast', 'Acenda todos os braseiros antes que as chamas se apaguem! (14s)'); }
        });
        b.radius = 1; braz.push(b); this.breakables.push(b);
        this.boxes.push({ minX: bowl.position.x - 0.8, maxX: bowl.position.x + 0.8, minZ: bowl.position.z - 0.8, maxZ: bowl.position.z + 0.8, bottom: 0, top: 1.4 });
        void i;
      });
    } else {
      // levers: pattern on mural
      const pattern: number[] = [0, 1, 2].map(() => (r.chance(0.5) ? 1 : 0));
      if (pattern.indexOf(1) < 0) pattern[1] = 1;
      const state = [0, 0, 0];
      const levers: THREE.Group[] = [];
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#1a1410'; ctx.fillRect(0, 0, 256, 96); ctx.fillStyle = '#' + new THREE.Color(th.accent).getHexString(); ctx.font = 'bold 56px serif'; ctx.textAlign = 'center';
      pattern.forEach((v, i) => ctx.fillText(v ? '▲' : '▼', 50 + i * 78, 70));
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), toneMapped: false }));
      mural.position.set(cx, 4.5, cz + room.half - 0.12); mural.rotation.y = Math.PI; room.group.add(mural);
      for (let i = 0; i < 3; i++) {
        const lg = new THREE.Group(); lg.position.set(cx - 5 + i * 5, 0, cz + 4);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 0.8), toon(0x4a4a4a)); base.position.y = 0.5; lg.add(base);
        const handle = new THREE.Group(); handle.position.y = 1;
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6), toon(0x8a6a4a)); stick.position.y = 0.7; handle.add(stick);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.18), glow(th.accent)); knob.position.y = 1.4; handle.add(knob);
        handle.rotation.x = 0.7; handle.name = 'h'; lg.add(handle); room.group.add(lg); levers.push(lg);
        this.interactables.push({ pos: lg.position.clone(), r: 2.2, label: 'Puxar alavanca', id: `lever${room.idx}_${i}`, act: () => {
          if (room.puzzle.solved) return;
          state[i] = 1 - state[i]; handle.rotation.x = state[i] ? -0.7 : 0.7; audio.play('door', 0.4);
          if (state.every((v, k) => v === pattern[k])) this.solvePuzzle(room);
        } });
      }
      room.puzzle = { kind: 'levers', pattern, state, levers, solved: false };
    }
  }
  private solvePuzzle(room: Room) {
    if (room.puzzle.solved) return;
    room.puzzle.solved = true; room.state = 'cleared';
    audio.play('puzzle'); events.emit('toast', 'Quebra-cabeça resolvido!');
    this.openGates(room);
    this.game.spawnChest(new THREE.Vector3(room.cx, 0, room.cz), 2, `d_${this.def.id}_${this.floor}_p${room.idx}`, this.level);
    this.game.data.count('puzzles');
  }
  buildExitPortal(pos: THREE.Vector3, entrance = false) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.2, 8, 32), glow(entrance ? 0x9fe8ff : this.theme.accent, 1));
    ring.position.copy(pos).setY(2.2); this.group.add(ring);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), glow(entrance ? 0x2a6a8a : this.theme.accent, 0.35)); inner.position.copy(ring.position); this.group.add(inner);
    const isLab = this.def.id === 'labyrinth';
    this.interactables.push({ pos: pos.clone(), r: 3, id: entrance ? 'exit_in' : 'exit_out', label: entrance ? 'Sair da masmorra' : isLab ? `Descer ao andar ${this.floor + 1}` : 'Retornar ao mundo', act: () => {
      if (entrance) this.game.exitDungeon(false);
      else if (isLab) this.game.enterDungeon('labyrinth', this.floor + 1);
      else this.game.exitDungeon(true);
    } });
    if (!entrance) this.exitPortal = ring;
  }
  closeGates(room: Room) {
    for (const d of room.doors) if (d.gate) {
      const gate = d.gate; gate.position.y = 0;
      const p = gate.position; const horiz = d.dir % 2 === 0;
      d.box = { minX: p.x - (horiz ? 3.3 : 0.4), maxX: p.x + (horiz ? 3.3 : 0.4), minZ: p.z - (horiz ? 0.4 : 3.3), maxZ: p.z + (horiz ? 0.4 : 3.3), bottom: 0, top: 6 };
      this.game.colliders.addBox(d.box);
      // also the neighbor's gate on the same doorway
    }
    audio.play('door');
  }
  openGates(room: Room) {
    for (const d of room.doors) if (d.gate) { d.gate.position.y = -4.6; if (d.box) { this.game.colliders.removeBox(d.box); d.box = undefined; } }
    audio.play('door', 0.6);
  }
  roomAt(p: THREE.Vector3) { return this.rooms.find((r) => Math.abs(p.x - r.cx) < r.half - 1.2 && Math.abs(p.z - r.cz) < r.half - 1.2); }

  update(dt: number, t: number) {
    const pl = this.game.player;
    const room = this.roomAt(pl.pos);
    // only show nearby rooms (culling) + lights
    for (const r of this.rooms) {
      const d = Math.hypot(r.cx - pl.pos.x, r.cz - pl.pos.z);
      r.group.visible = d < 110;
      if (r.light) r.light.visible = d < 70;
    }
    if (room) {
      this.currentRoom = room.idx;
      if (!room.visited) { room.visited = true; }
      if (room.state === 'idle') this.activateRoom(room);
      if (room.state === 'cleared' && (room.type === 'combat' || room.type === 'miniboss' || room.type === 'entrance')) this.game.setCheckpoint(new THREE.Vector3(room.cx, 0, room.cz));
    }
    for (const r of this.rooms) {
      if (r.state === 'active') this.updateActiveRoom(r, dt);
      if (r.traps.length && Math.hypot(r.cx - pl.pos.x, r.cz - pl.pos.z) < 40) this.updateTraps(r, dt, t);
      if (r.puzzle && !r.puzzle.solved) this.updatePuzzle(r, dt, room === r);
    }
    for (const b of this.breakables) if (b.flash > 0) { b.updateStatus(dt); b.mesh.position.x += (Math.random() - 0.5) * 0.05 * b.flash; }
    if (this.exitPortal) this.exitPortal.rotation.z += dt;
  }
  private activateRoom(room: Room) {
    const g = this.game;
    switch (room.type) {
      case 'combat': room.state = 'active'; this.closeGates(room); this.spawnWave(room); break;
      case 'miniboss': {
        room.state = 'active'; this.closeGates(room);
        const e = g.spawnEnemy(this.def.miniboss, new THREE.Vector3(room.cx, 0, room.cz + 4), this.level + 1, { miniboss: true });
        room.enemies.push(e); events.emit('toast', `${e.name} desperta!`); audio.play('roar', 0.6);
        break;
      }
      case 'puzzle': room.state = 'active'; this.closeGates(room); this.openEntryGate(room); break;
      case 'trap': room.state = 'cleared'; break;
      case 'exit': room.state = 'cleared'; this.buildExitPortal(new THREE.Vector3(room.cx, 0, room.cz)); this.onFloorCleared(); break;
      case 'arena': room.state = 'active'; this.closeGates(room); this.arena = { wave: 0, rest: 2.5, kills: 0, exitId: '' }; events.emit('banner', 'Arena dos Ecos', 'Sobreviva o máximo que puder!', 'region'); break;
      case 'boss': {
        room.state = 'active'; this.closeGates(room);
        const bossId = this.def.id === 'labyrinth' ? LAB_BOSSES[Math.floor(this.floor / 5 - 1) % 5] : this.def.boss;
        this.boss = g.spawnBoss(bossId, new THREE.Vector3(room.cx, 0, room.cz + 6), this.ascended || this.def.id === 'labyrinth');
        this.boss.arenaCenter.set(room.cx, 0, room.cz); this.boss.arenaR = room.half - 3;
        break;
      }
    }
  }
  private openEntryGate(room: Room) {
    // keep the gate we came from open so the player is not trapped while solving
    const prev = room.doors.find((d) => d.to < room.idx);
    if (prev?.gate) { prev.gate.position.y = -4.6; if (prev.box) { this.game.colliders.removeBox(prev.box); prev.box = undefined; } }
  }
  private spawnWave(room: Room) {
    const r = this.rng; const n = Math.min(7, 3 + Math.floor(this.level / 12) + (this.def.id === 'labyrinth' ? Math.floor(this.floor / 4) : 0));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r.next();
      const id = this.def.id === 'labyrinth' && r.chance(0.4) ? r.pick(['thornling', 'bandit', 'rime_knight', 'sand_raider', 'hollow_soldier', 'sentinel', 'ice_wraith', 'bog_witch']) : r.pick(this.def.enemies);
      const p = new THREE.Vector3(room.cx + Math.cos(a) * 7, 0, room.cz + Math.sin(a) * 7);
      this.game.vfx.pillar(p, 5, 1, this.theme.accent, 0.6);
      const e = this.game.spawnEnemy(id, p, this.level + r.int(-1, 1));
      e.leashR = 200; e.state = 'chase';
      room.enemies.push(e);
    }
    room.waves--;
  }
  arena: { wave: number; rest: number; kills: number; exitId: string } | null = null;
  private updateArena(room: Room, dt: number) {
    const a = this.arena!; const g = this.game;
    const before = room.enemies.length;
    room.enemies = room.enemies.filter((e) => !e.dead);
    a.kills += before - room.enemies.length;
    const bossAlive = this.boss && !this.boss.dead;
    if (this.boss && this.boss.dead && this.boss.stateT > 2) { g.onBossDefeated(this.boss, true); this.boss.dispose(); g.combat.remove(this.boss); g.bosses = g.bosses.filter((b) => b !== this.boss); this.boss = null; }
    if (room.enemies.length || bossAlive || this.boss) return;
    if (a.rest > 0) {
      const prev = a.rest; a.rest -= dt;
      if (a.wave > 0 && Math.ceil(prev) !== Math.ceil(a.rest) && a.rest > 0 && a.rest < 4) events.emit('toast', `Próxima onda em ${Math.ceil(a.rest)}...`);
      return;
    }
    if (a.wave > 0) this.arenaReward(a.wave);
    a.wave++; a.rest = 7;
    this.removeArenaExit();
    const w = a.wave; const lvl = Math.max(this.level, g.data.level - 2) + Math.floor(w / 2);
    events.emit('banner', `Onda ${w}`, w % 10 === 0 ? 'Um guardião desperta!' : w % 5 === 0 ? 'Elite à vista!' : 'Prepare-se!', w % 10 === 0 ? 'boss' : 'region');
    audio.play('roar', 0.5);
    if (w % 10 === 0) {
      const bossId = LAB_BOSSES[(w / 10 - 1) % LAB_BOSSES.length];
      this.boss = g.spawnBoss(bossId, new THREE.Vector3(room.cx, 0, room.cz + 6), true);
      this.boss.arenaCenter.set(room.cx, 0, room.cz); this.boss.arenaR = room.half - 3;
      return;
    }
    const pool = ['bandit', 'thornling', 'vale_wolf', 'temple_guard', 'frost_wolf', 'rime_knight', 'sand_raider', 'dune_archer', 'hollow_soldier', 'bog_witch', 'sentinel', 'aether_wisp', 'abyss_spawn', 'abyss_caster', 'cursed_knight'];
    const tier = Math.min(pool.length - 4, Math.floor(w / 2));
    const n = Math.min(9, 3 + Math.floor(w / 2));
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + this.rng.next();
      const p = new THREE.Vector3(room.cx + Math.cos(ang) * 11, 0, room.cz + Math.sin(ang) * 11);
      g.vfx.pillar(p, 5, 1, this.theme.accent, 0.6);
      const id = pool[tier + this.rng.int(0, 3)];
      const e = g.spawnEnemy(id, p, lvl, w % 5 === 0 && i === 0 ? { miniboss: true } : undefined);
      e.leashR = 200; e.state = 'chase';
      room.enemies.push(e);
    }
  }
  private arenaReward(w: number) {
    const d = this.game.data;
    const gold = 25 + w * 12, xp = 30 + w * 18, tokens = 1 + Math.floor(w / 5) + (w % 10 === 0 ? 5 : 0);
    d.gold += gold; d.addXp(xp);
    d.flags.arenaTokens = ((d.flags.arenaTokens as number) || 0) + tokens;
    if (w > ((d.flags.arenaBest as number) || 0)) { d.flags.arenaBest = w; events.emit('toast', `Novo recorde na Arena: onda ${w}!`, 'main'); }
    events.emit('toast', `Onda ${w} vencida · +${gold} ouro · +${xp} XP · +${tokens} Fichas da Arena`, 'main');
    d.count('arenaWaves');
    if (w % 5 === 0) this.game.spawnChest(new THREE.Vector3(this.rooms[1].cx + 5, 0, this.rooms[1].cz - 5), w >= 20 ? 3 : 2, `d_arena_w${w}_${Date.now()}_a`, d.level + Math.floor(w / 3));
    this.addArenaExit();
  }
  private addArenaExit() {
    const room = this.rooms[1];
    this.arena!.exitId = 'arena_exit';
    this.interactables.push({ id: 'arena_exit', pos: new THREE.Vector3(room.cx, 0, room.cz - room.half + 4), r: 3, label: 'Sair da Arena com as recompensas', act: () => this.game.exitDungeon(true) });
  }
  private removeArenaExit() { this.interactables = this.interactables.filter((i) => i.id !== 'arena_exit'); }
  private updateActiveRoom(room: Room, dt: number) {
    if (room.type === 'arena') { this.updateArena(room, dt); return; }
    room.enemies = room.enemies.filter((e) => !e.dead);
    if (room.type === 'boss') {
      const b = this.boss;
      if (b && b.dead && b.stateT > 2.5) {
        if (this.def.id === 'spire' && b.def.id === 'aldric' && !this.bossPhase2Spawned) {
          this.bossPhase2Spawned = true; b.dispose();
          this.game.onBossDefeated(b, true);
          this.game.cinematicDialogue([{ s: 'Aldric', t: 'Não... ainda não acabou. Se não posso controlá-la... que ela me consuma!' }, { s: "Vael'Zhar", t: 'FINALMENTE... UM CORPO... E CINCO CORAÇÕES...' }], () => {
            this.boss = this.game.spawnBoss('vaelzhar', new THREE.Vector3(room.cx, 0, room.cz + 4), false);
            this.boss.arenaCenter.set(room.cx, 0, room.cz); this.boss.arenaR = room.half - 3;
          });
          return;
        }
        room.state = 'cleared';
        this.openGates(room);
        this.game.onBossDefeated(b, false);
        this.onDungeonComplete(room);
      }
      return;
    }
    if (room.enemies.length === 0 && room.type !== 'puzzle') {
      if (room.waves > 0) { this.spawnWave(room); return; }
      room.state = 'cleared'; this.openGates(room);
      audio.play('quest', 0.6);
      if (room.type === 'miniboss') this.game.spawnChest(new THREE.Vector3(room.cx, 0, room.cz), 2, `d_${this.def.id}_${this.floor}_m${room.idx}`, this.level + 2);
      else if (this.rng.chance(0.35)) this.game.spawnChest(new THREE.Vector3(room.cx + 4, 0, room.cz), 0, `d_${this.def.id}_${this.floor}_c${room.idx}`, this.level);
    }
  }
  private onDungeonComplete(room: Room) {
    this.completed = true;
    const g = this.game;
    this.game.spawnChest(new THREE.Vector3(room.cx - 4, 0, room.cz - 4), 4, `d_${this.def.id}_${this.floor}_boss${g.data.ngPlus}_${this.ascended ? 'a' : ''}`, this.level + 3, this.def.bossWeapon && (!g.data.dungeonsCleared[this.def.id] || this.ascended) ? this.def.bossWeapon : undefined);
    this.buildExitPortal(new THREE.Vector3(room.cx, 0, room.cz + room.half - 4));
    if (this.def.id === 'labyrinth') this.onFloorCleared();
    else g.onDungeonCleared(this.def);
  }
  private onFloorCleared() {
    const d = this.game.data;
    d.labBest = Math.max(d.labBest, this.floor);
    d.labFloor = this.floor + 1;
    d.count('labFloors');
    events.emit('labFloor', this.floor);
    const today = new Date().toISOString().slice(0, 10);
    if (d.flags.labDailyDate !== today) { d.flags.labDailyDate = today; d.flags.labDailyFloors = 0; }
    if (d.flags.labDailyFloors < 3) {
      d.flags.labDailyFloors++;
      const core = this.floor >= 5 ? 1 : 0;
      d.gold += 150 * this.floor; d.addStack('aether_shard', 1); if (core) d.addStack('abyss_core', core);
      events.emit('toast', `Bênção Diária do Abismo (${d.flags.labDailyFloors}/3): +${150 * this.floor} ouro, +1 Fragmento de Éter${core ? ', +1 Núcleo Abissal' : ''}`);
    }
  }
  private updateTraps(room: Room, dt: number, t: number) {
    const pl = this.game.player; const g = this.game;
    for (const tr of room.traps) {
      const ph = ((t + tr.offset) % tr.period) / tr.period;
      switch (tr.kind) {
        case 'spikes': {
          const sp = tr.mesh.getObjectByName('sp')!; const warn = tr.mesh.getObjectByName('warn') as THREE.Mesh;
          const up = ph > 0.45 && ph < 0.7;
          (warn.material as THREE.MeshBasicMaterial).opacity = ph > 0.2 && ph <= 0.45 ? 0.3 + Math.sin(t * 30) * 0.2 : 0;
          sp.position.y = up ? Math.min(0, sp.position.y + dt * 20) : Math.max(-1.3, sp.position.y - dt * 4);
          if (up && !tr.hit && Math.abs(pl.pos.x - tr.pos.x) < 1.9 && Math.abs(pl.pos.z - tr.pos.z) < 1.9 && pl.pos.y < 0.8) { tr.hit = true; g.combat.applyHit(pl, { dmg: 18 + this.level * 3.2, posture: 0, knock: 2, dir: new THREE.Vector3(0, 0, 1), source: null, unblockable: true }); }
          if (!up) { if (tr.hit) { tr.hit = false; } }
          if (ph > 0.45 && ph < 0.47) audio.play('trap', 0.25);
          break;
        }
        case 'pendulum': {
          const ang = Math.sin(t * Math.PI * 2 / tr.period + tr.offset * 2) * 1.2;
          tr.mesh.rotation.x = ang;
          const bx = tr.pos.x, bz = tr.pos.z + Math.sin(ang) * 6, by = tr.pos.y - Math.cos(ang) * 6;
          if (Math.abs(pl.pos.x - bx) < 1.2 && Math.abs(pl.pos.z - bz) < 2 && pl.pos.y + 1 > by - 1.8) {
            if (!tr.hit) { tr.hit = true; g.combat.applyHit(pl, { dmg: 22 + this.level * 3.5, posture: 0, knock: 4, dir: new THREE.Vector3(0, 0, Math.sign(Math.cos(ang))), source: null, unblockable: true, heavy: true }); }
          } else tr.hit = false;
          break;
        }
        case 'flame': {
          const on = ph > 0.55 && ph < 0.85;
          const dirx = tr.dir === 1 ? 1 : -1;
          if (on && Math.random() < 0.8) for (let k = 0; k < 2; k++) g.vfx.emit(tr.pos.clone().add(new THREE.Vector3(dirx * (1 + Math.random() * 10), 0, 0)), 1, 0xff7020, { speed: 1.5, up: 1, life: 0.4, size: 0.9, grav: -2, dir: new THREE.Vector3(dirx, 0, 0) });
          if (ph > 0.4 && ph < 0.55 && Math.random() < 0.3) g.vfx.emit(tr.pos, 1, 0xff4020, { speed: 0.5, life: 0.3, size: 0.4 });
          const inLine = Math.abs(pl.pos.z - tr.pos.z) < 1.3 && (pl.pos.x - tr.pos.x) * dirx > 0 && (pl.pos.x - tr.pos.x) * dirx < 12;
          if (on && inLine && !tr.hit) { tr.hit = true; g.combat.applyHit(pl, { dmg: 16 + this.level * 3, posture: 0, knock: 1, dir: new THREE.Vector3(dirx, 0, 0), source: null, unblockable: true, element: 'flame' }); audio.play('fire', 0.4); }
          if (!on) tr.hit = false;
          break;
        }
        case 'turret': {
          tr.mesh.rotation.y = Math.atan2(pl.pos.x - tr.pos.x, pl.pos.z - tr.pos.z) + Math.PI;
          if (ph < tr.extra?.last) {
            const from = tr.pos.clone().add(new THREE.Vector3(0, 0.6, 0));
            const dir = pl.center().sub(from).normalize();
            if (pl.pos.distanceTo(tr.pos) < 30) g.combat.spawnProjectile({ pos: from, vel: dir.multiplyScalar(22), team: 'enemy', shape: 'arrow', color: 0xffc080, hit: { dmg: 12 + this.level * 2.5, posture: 5, knock: 0.5, source: null } });
          }
          tr.extra = { last: ph };
          break;
        }
      }
    }
  }
  private updatePuzzle(room: Room, dt: number, inside: boolean) {
    const pz = room.puzzle; const pl = this.game.player;
    if (pz.kind === 'plates' && inside) {
      let on = -1;
      pz.plates.forEach((p: THREE.Mesh, i: number) => { if (Math.hypot(pl.pos.x - p.position.x, pl.pos.z - p.position.z) < 1.4) on = i; });
      if (on !== pz.onPlate) {
        pz.onPlate = on;
        if (on >= 0) {
          const plate = pz.plates[on] as THREE.Mesh;
          if (pz.order[pz.step] === on) {
            pz.step++; plate.position.y = 0.02; plate.material = toon(this.theme.accent, { emissive: this.theme.accent, emissiveIntensity: 0.8 });
            audio.play('pickup', 0.7, 1 + pz.step * 0.15);
            if (pz.step >= pz.order.length) this.solvePuzzle(room);
          } else if (!pz.order.slice(0, pz.step).includes(on)) {
            pz.step = 0; audio.play('error');
            pz.plates.forEach((p: THREE.Mesh) => { p.position.y = 0.12; p.material = toon(0x6a6a70, { rim: 0.4 }); });
            events.emit('toast', 'Sequência errada! Guardiões despertam...');
            for (let i = 0; i < 2; i++) { const e = this.game.spawnEnemy(this.def.enemies[0], new THREE.Vector3(room.cx + (i ? 5 : -5), 0, room.cz), this.level); e.state = 'chase'; e.leashR = 200; room.enemies.push(e); }
          }
        }
      }
    }
    if (pz.kind === 'braziers' && pz.lit > 0) {
      if (pz.lit >= 4) { this.solvePuzzle(room); return; }
      pz.timer -= dt;
      if (pz.timer <= 0) {
        pz.lit = 0; audio.play('error'); events.emit('toast', 'As chamas se apagaram. Tente novamente.');
        pz.flames.forEach((f: THREE.Mesh) => (f.visible = false));
        pz.braz.forEach((b: Breakable) => { b.dead = false; b.hp = 1; });
      }
    }
  }
  /** Reset an active room after the player dies. */
  resetAfterDeath() {
    for (const r of this.rooms) {
      if (r.state === 'active' && r.type !== 'puzzle') {
        r.enemies.forEach((e) => { e.dead = true; e.removed = true; });
        r.enemies = []; r.state = 'idle'; r.waves = r.type === 'combat' ? 1 : 1; this.openGates(r);
        if (r.type === 'boss' && this.boss) { this.boss.dispose(); this.game.combat.remove(this.boss); this.boss = null; this.bossPhase2Spawned = false; }
      }
    }
  }
  ground(x: number, z: number) { void x; void z; return 0; }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  }
}
