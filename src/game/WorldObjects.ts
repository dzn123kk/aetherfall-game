import * as THREE from 'three';
import type { Game } from './Game';
import { toon, glow } from '../world/Materials';
import { chestLoot, bossWeapon, LootResult } from '../rpg/Loot';
import { RNG } from '../core/math';
import { REGIONS } from '../data/world';
import { audio } from '../audio/Audio';
import { events } from '../core/Events';
import { todayKey } from '../rpg/Quests';

export interface ChestObj { id: string; pos: THREE.Vector3; tier: number; level: number; region: number; group: THREE.Group; lid: THREE.Group; opened: boolean; openT: number; bossWeapon?: { type: any; name: string; perk: string }; persistent: boolean; inDungeon: boolean; glowMesh: THREE.Mesh }
export interface NodeObj { id: string; kind: 'herb' | 'ore'; item: string; pos: THREE.Vector3; mesh: THREE.Object3D; taken: boolean }
export interface ShardObj { id: string; pos: THREE.Vector3; mesh: THREE.Group; taken: boolean; inDungeon: boolean }

const TIER_COLORS = [0x8a5a2a, 0x6a7a8a, 0x3a6ac8, 0x9a40d8, 0xffb830];
const HERBS = ['herb_green', 'herb_frost', 'herb_sun', 'herb_shadow', 'herb_light'];
const HERB_COL = [0x6ad36a, 0xa0e0ff, 0xffc040, 0x9060c0, 0xfff0a0];

export class WorldObjects {
  chests: ChestObj[] = [];
  nodes: NodeObj[] = [];
  shards: ShardObj[] = [];
  group = new THREE.Group();
  dungeonGroup = new THREE.Group();
  constructor(public game: Game) {
    game.engine.scene.add(this.group);
    game.engine.scene.add(this.dungeonGroup);
  }
  /** Build all open-world collectables. */
  buildWorld() {
    const g = this.game, s = g.structures;
    for (const c of s.chests) {
      const reg = REGIONS[c.region];
      const lvl = Math.round((reg.level[0] + reg.level[1]) / 2);
      this.addChest(new THREE.Vector3(c.x, g.terrain.getHeight(c.x, c.z), c.z), c.tier, c.id, lvl, c.region, false);
    }
    for (const sh of s.shards) this.addShard(new THREE.Vector3(sh.x, sh.y, sh.z), sh.id, false);
    // gatherable nodes (respawn daily)
    const rng = new RNG(777);
    let id = 0;
    for (let r = 0; r < 5; r++) {
      const reg = REGIONS[r];
      let herbs = 0, ores = 0;
      for (let i = 0; i < 4000 && (herbs < 40 || ores < 14); i++) {
        const x = reg.cx + rng.range(-360, 360), z = reg.cz + rng.range(-360, 360);
        if (g.terrain.regionAt(x, z) !== r || !s.validGround(x, z, 0.35) || s.nearAny(x, z, 4)) continue;
        const y = g.terrain.getHeight(x, z);
        if (herbs < 40 && rng.chance(0.75)) { this.addNode('herb', HERBS[r], new THREE.Vector3(x, y, z), 'n' + id++, HERB_COL[r]); herbs++; }
        else if (ores < 14) { this.addNode('ore', r >= 3 ? 'ore_silver' : 'ore_iron', new THREE.Vector3(x, y, z), 'n' + id++, r >= 3 ? 0xd0e0ff : 0xa8a8b0); ores++; }
      }
      // a few extra herb_green everywhere for early quest
      if (r === 0) for (let i = 0; i < 400 && herbs < 52; i++) {
        const x = 190 + rng.range(-120, 120), z = 170 + rng.range(-120, 120);
        if (!s.validGround(x, z, 0.35) || s.nearAny(x, z, 4)) continue;
        this.addNode('herb', 'herb_green', new THREE.Vector3(x, g.terrain.getHeight(x, z), z), 'n' + id++, HERB_COL[0]); herbs++;
      }
    }
    this.refreshNodes();
  }
  refreshNodes() {
    const d = this.game.data;
    const day = todayKey();
    if (d.flags.gatherDay !== day) { d.flags.gatherDay = day; d.flags.gathered = []; }
    const taken = new Set<string>(d.flags.gathered || []);
    for (const n of this.nodes) { n.taken = taken.has(n.id); n.mesh.visible = !n.taken; }
    for (const c of this.chests) if (!c.inDungeon && d.chests.includes(c.id) && !c.opened) this.setOpened(c);
    for (const s of this.shards) if (!s.inDungeon && d.shards.includes(s.id)) { s.taken = true; s.mesh.visible = false; }
  }
  private addNode(kind: 'herb' | 'ore', item: string, pos: THREE.Vector3, id: string, col: number) {
    let mesh: THREE.Object3D;
    if (kind === 'herb') {
      const gr = new THREE.Group();
      for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.6, 4), toon(0x3a8a3a)); l.position.set(Math.cos(i * 1.6) * 0.12, 0.3, Math.sin(i * 1.6) * 0.12); l.rotation.set(Math.sin(i) * 0.4, 0, Math.cos(i) * 0.4); gr.add(l); }
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), toon(col, { emissive: col, emissiveIntensity: 0.9 })); f.position.y = 0.62; gr.add(f);
      mesh = gr;
    } else {
      const gr = new THREE.Group();
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), toon(0x6a6a70, { rim: 0.3 })); r.scale.y = 0.7; r.position.y = 0.4; r.castShadow = true; gr.add(r);
      for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), toon(col, { emissive: col, emissiveIntensity: 0.6, rim: 0.8 })); c.position.set(Math.cos(i * 1.3) * 0.55, 0.45 + Math.sin(i * 2) * 0.2, Math.sin(i * 1.3) * 0.55); gr.add(c); }
      mesh = gr;
    }
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.nodes.push({ id, kind, item, pos, mesh, taken: false });
  }
  addChest(pos: THREE.Vector3, tier: number, id: string, level: number, region: number, inDungeon: boolean, bw?: ChestObj['bossWeapon']) {
    const persistent = !id.startsWith('d_labyrinth') && !id.endsWith('_a') && !id.startsWith('ev_');
    if (inDungeon && persistent && this.game.data.chests.includes(id)) return null; // already looted
    const group = new THREE.Group();
    const wood = toon(TIER_COLORS[Math.min(4, tier)], { rim: 0.3 });
    const metal = toon(tier >= 3 ? 0xffd060 : 0xc8c8d0, { rim: 0.7, emissive: tier >= 3 ? 0x806010 : 0, emissiveIntensity: 0.4 });
    const sc = 1 + tier * 0.12;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), wood); base.position.y = 0.35; base.castShadow = true; group.add(base);
    for (const sx of [-0.45, 0.45]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.82), metal); b.position.set(sx, 0.36, 0); group.add(b); }
    const lid = new THREE.Group(); lid.position.set(0, 0.7, -0.4); group.add(lid);
    const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 10, 1, false, 0, Math.PI), wood); lm.rotation.z = Math.PI / 2; lm.position.z = 0.4; lm.castShadow = true; lid.add(lm);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.06), metal); lock.position.set(0, -0.05, 0.82); lid.add(lock);
    const gm = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 20), glow(TIER_COLORS[Math.min(4, tier)] | 0x404040, 0.35)); gm.position.y = 0.03; group.add(gm);
    group.scale.setScalar(sc);
    group.position.copy(pos);
    group.rotation.y = inDungeon ? 0 : (pos.x * 13.7 + pos.z) % 6.28;
    (inDungeon ? this.dungeonGroup : this.group).add(group);
    const c: ChestObj = { id, pos: pos.clone(), tier, level, region, group, lid, opened: false, openT: 0, bossWeapon: bw, persistent, inDungeon, glowMesh: gm };
    this.chests.push(c);
    if (inDungeon) { audio.play('chest', 0.4, 1.4); this.game.vfx.pillar(pos, 4, 1, TIER_COLORS[Math.min(4, tier)], 0.6); }
    return c;
  }
  private setOpened(c: ChestObj) { c.opened = true; c.openT = 1; c.lid.rotation.x = -1.9; c.glowMesh.visible = false; }
  openChest(c: ChestObj) {
    if (c.opened) return;
    const g = this.game, d = g.data;
    c.opened = true; c.openT = 0; c.glowMesh.visible = false;
    const loot: LootResult = chestLoot(c.tier, Math.max(c.level, Math.min(d.level, c.level + 4)), c.region, d.ngPlus * 0.1);
    if (c.bossWeapon) loot.gear.unshift(bossWeapon(c.bossWeapon.type, c.bossWeapon.name, c.bossWeapon.perk, c.level, !!g.dungeon?.ascended));
    g.grantLoot(loot);
    if (c.persistent) d.chests.push(c.id);
    d.count('chests');
    audio.play('chest');
    g.vfx.emit(c.pos.clone().add(new THREE.Vector3(0, 1, 0)), 40, TIER_COLORS[Math.min(4, c.tier)] | 0x606060, { speed: 4, up: 5, life: 1, size: 0.3 });
    g.vfx.pillar(c.pos, 5, 0.8, 0xffe8a0, 0.8);
  }
  addShard(pos: THREE.Vector3, id: string, inDungeon: boolean) {
    if (this.game.data.shards.includes(id)) return;
    const gr = new THREE.Group();
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), toon(0x80fff0, { emissive: 0x40e0d0, emissiveIntensity: 1.4, rim: 1 })); m.scale.y = 1.5; gr.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 6, 24), glow(0x80fff0, 0.7)); gr.add(ring);
    gr.position.copy(pos);
    (inDungeon ? this.dungeonGroup : this.group).add(gr);
    this.shards.push({ id, pos: pos.clone(), mesh: gr, taken: false, inDungeon });
  }
  clearDungeon() {
    this.chests = this.chests.filter((c) => { if (c.inDungeon) { c.group.removeFromParent(); return false; } return true; });
    this.shards = this.shards.filter((s) => { if (s.inDungeon) { s.mesh.removeFromParent(); return false; } return true; });
    this.dungeonGroup.clear();
  }
  setWorldVisible(v: boolean) { this.group.visible = v; }
  gather(n: NodeObj) {
    if (n.taken) return;
    const g = this.game, d = g.data;
    n.taken = true; n.mesh.visible = false;
    (d.flags.gathered ||= []).push(n.id);
    const qty = n.kind === 'herb' ? 1 + (Math.random() < 0.35 ? 1 : 0) : 2 + Math.floor(Math.random() * 2);
    d.addStack(n.item, qty);
    if (n.kind === 'herb') d.count('herbs', qty);
    if (n.kind === 'ore' && Math.random() < 0.25) d.addStack('crystal', 1);
    events.emit('pickup', n.item, qty);
    audio.play(n.kind === 'herb' ? 'pickup' : 'hit', 0.6, n.kind === 'ore' ? 1.4 : 1);
    g.vfx.emit(n.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 14, n.kind === 'herb' ? 0x9fff9f : 0xe0e0ff, { speed: 2, up: 2, life: 0.6, size: 0.2 });
  }
  update(dt: number, t: number, ppos: THREE.Vector3) {
    const g = this.game;
    const inD = !!g.dungeon;
    for (const c of this.chests) {
      if (c.inDungeon !== inD) continue;
      const dd = c.pos.distanceToSquared(ppos);
      c.group.visible = dd < 200 * 200;
      if (c.opened && c.openT < 1) { c.openT = Math.min(1, c.openT + dt * 2.5); c.lid.rotation.x = -1.9 * (1 - Math.pow(1 - c.openT, 3)); }
      if (!c.opened && dd < 900) (c.glowMesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(t * 3) * 0.12;
    }
    for (const s of this.shards) {
      if (s.taken || s.inDungeon !== inD) continue;
      const dd = s.pos.distanceToSquared(ppos);
      s.mesh.visible = dd < 250 * 250;
      s.mesh.rotation.y = t * 1.5; s.mesh.position.y = s.pos.y + Math.sin(t * 2 + s.pos.x) * 0.2;
      s.mesh.children[1].rotation.x = t;
      if (dd < 2.2 * 2.2 + 1) {
        s.taken = true; s.mesh.visible = false;
        if (!g.data.shards.includes(s.id)) { g.data.shards.push(s.id); g.data.maxStaminaBonus += 2; }
        audio.play('perfect', 0.7, 1.3);
        g.vfx.emit(s.pos, 30, 0x80fff0, { speed: 3, up: 3, life: 0.9, size: 0.3 });
        events.emit('toast', `Fragmento de Eco coletado (${g.data.shards.length}) — Vigor máximo +2`, 'shard');
        events.emit('shard');
      }
    }
    if (!inD) for (const n of this.nodes) if (!n.taken) n.mesh.visible = n.pos.distanceToSquared(ppos) < 90 * 90;
  }
}
