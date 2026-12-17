import * as THREE from 'three';
import type { Game } from './Game';
import { REGION_ENEMIES, REGION_ELITES } from '../data/enemies';
import { REGIONS } from '../data/world';
import { glow, toon } from '../world/Materials';
import { audio } from '../audio/Audio';
import { events } from '../core/Events';
import type { Enemy } from '../entities/Enemy';

type Kind = 'ambush' | 'meteor' | 'rift' | 'merchant';
interface ActiveEvent { kind: Kind; pos: THREE.Vector3; t: number; enemies: Enemy[]; obj?: THREE.Object3D; wave: number; done: boolean; marker?: THREE.Mesh }

/** Random open-world events: ambushes, falling star shards, corruption rifts, wandering merchant. */
export class WorldEvents {
  timer = 120;
  active: ActiveEvent | null = null;
  serial = 0;
  constructor(public game: Game) {}
  get regionIdx() { return this.game.region; }
  level() { const r = REGIONS[this.regionIdx].level; return Math.max(r[0], Math.min(r[1], this.game.data.level)); }
  findSpot(min: number, max: number) {
    const g = this.game, p = g.player.pos;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, d = min + Math.random() * (max - min);
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (g.structures.validGround(x, z, 0.25) && !g.structures.nearAny(x, z, 10)) return new THREE.Vector3(x, g.terrain.getHeight(x, z), z);
    }
    return null;
  }
  update(dt: number) {
    const g = this.game;
    if (g.dungeon || g.mode !== 'world') return;
    if (this.active) return this.updateActive(dt);
    if (g.inCombat || g.player.cutscene || g.data.chapter < 1 && !g.quests.isDone('mq_0')) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 150 + Math.random() * 150;
    const roll = Math.random();
    this.start(roll < 0.3 ? 'ambush' : roll < 0.55 ? 'meteor' : roll < 0.82 ? 'rift' : 'merchant');
  }
  start(kind: Kind) {
    const g = this.game;
    const lvl = this.level();
    if (kind === 'ambush') {
      const list = REGION_ENEMIES[this.regionIdx];
      const ev: ActiveEvent = { kind, pos: g.player.pos.clone(), t: 0, enemies: [], wave: 0, done: false };
      for (let i = 0; i < 3 + (Math.random() < 0.5 ? 1 : 0); i++) {
        const a = (i / 4) * Math.PI * 2 + Math.random();
        const x = g.player.pos.x + Math.cos(a) * 14, z = g.player.pos.z + Math.sin(a) * 14;
        const e = g.spawnEnemy(list[Math.floor(Math.random() * list.length)], new THREE.Vector3(x, g.terrain.getHeight(x, z), z), lvl);
        e.state = 'chase'; e.leashR = 80; e.tags.push('event'); ev.enemies.push(e);
      }
      this.active = ev;
      events.emit('banner', 'Emboscada!', 'Sobreviva ao ataque', 'event');
      audio.play('roar', 0.5, 1.3);
    } else if (kind === 'meteor') {
      const pos = this.findSpot(50, 110); if (!pos) return;
      const ev: ActiveEvent = { kind, pos, t: 0, enemies: [], wave: 0, done: false };
      // falling star visual
      const star = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 0), glow(0x9fe8ff, 1));
      star.position.copy(pos).add(new THREE.Vector3(60, 140, 30));
      g.vfx.addTimed(star, 2.2, (k, o) => {
        o.position.lerpVectors(new THREE.Vector3(pos.x + 60, pos.y + 140, pos.z + 30), pos, k * k);
        if (Math.random() < 0.8) g.vfx.emit(o.position, 3, 0x9fe8ff, { speed: 1, up: 0, life: 0.8, size: 0.8, grav: 0 });
        if (k >= 0.99 && !ev.obj) this.meteorImpact(ev);
      });
      ev.marker = this.beacon(pos, 0x9fe8ff);
      this.active = ev;
      events.emit('banner', 'Estrela Cadente', 'Um fragmento de Éter caiu por perto', 'event');
      audio.play('magic', 0.8, 0.6);
    } else if (kind === 'rift') {
      const pos = this.findSpot(45, 90); if (!pos) return;
      const ev: ActiveEvent = { kind, pos, t: 0, enemies: [], wave: 0, done: false };
      const rift = new THREE.Group();
      const core = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.35, 8, 32), glow(0xff2060, 0.9)); core.position.y = 3; rift.add(core);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), glow(0x400010, 0.85)); inner.position.y = 3; rift.add(inner);
      for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), toon(0xff2060, { emissive: 0xc01040, emissiveIntensity: 1.4 })); const a = i / 6 * Math.PI * 2; c.position.set(Math.cos(a) * 4, 0.6, Math.sin(a) * 4); c.scale.y = 2; rift.add(c); }
      rift.position.copy(pos); g.engine.scene.add(rift); ev.obj = rift;
      ev.marker = this.beacon(pos, 0xff2060);
      this.active = ev;
      events.emit('banner', 'Fenda Corrompida', 'Feche a fenda antes que a corrupção se espalhe', 'event');
    } else {
      const pos = this.findSpot(25, 45); if (!pos) return;
      const ev: ActiveEvent = { kind, pos, t: 0, enemies: [], wave: 0, done: false };
      ev.obj = g.spawnWanderer(pos);
      ev.marker = this.beacon(pos, 0xffd060);
      this.active = ev;
      events.emit('banner', 'Mercador Errante', 'Um mercador raro montou acampamento por perto', 'event');
    }
    g.eventMarker = this.active ? this.active.pos : null;
  }
  private beacon(pos: THREE.Vector3, color: number) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 120, 12, 1, true), glow(color, 0.18));
    m.position.copy(pos).add(new THREE.Vector3(0, 60, 0));
    this.game.engine.scene.add(m);
    return m;
  }
  private meteorImpact(ev: ActiveEvent) {
    const g = this.game;
    g.vfx.shockwave(ev.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 14, 0x9fe8ff, 0.8);
    g.vfx.emit(ev.pos, 60, 0x9fe8ff, { speed: 10, up: 8, life: 1.2, size: 0.5 });
    g.combat.shake(0.6 * Math.max(0.2, 1 - g.player.pos.distanceTo(ev.pos) / 120));
    audio.play('slam', 0.8, 0.7);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), toon(0x9fe8ff, { emissive: 0x40a0d0, emissiveIntensity: 1.5, rim: 1 }));
    crystal.position.copy(ev.pos).add(new THREE.Vector3(0, 1.2, 0)); crystal.scale.y = 1.8;
    g.engine.scene.add(crystal); ev.obj = crystal;
    // guardians drawn by the star
    const list = REGION_ENEMIES[this.regionIdx];
    for (let i = 0; i < 2; i++) { const a = i * Math.PI; const e = g.spawnEnemy(list[i % list.length], ev.pos.clone().add(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6)), this.level()); e.leashR = 30; e.tags.push('event'); ev.enemies.push(e); }
  }
  private updateActive(dt: number) {
    const g = this.game, ev = this.active!;
    ev.t += dt;
    ev.enemies = ev.enemies.filter((e) => !e.dead);
    const dist = g.player.pos.distanceTo(ev.pos);
    if (ev.marker) (ev.marker.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(ev.t * 3) * 0.05;
    switch (ev.kind) {
      case 'ambush':
        if (ev.enemies.length === 0) { this.reward(ev, 1); this.end(); }
        else if (dist > 150) this.end(true);
        break;
      case 'meteor':
        if (ev.obj) { ev.obj.rotation.y += dt; if (ev.enemies.length === 0 && dist < 4) { this.reward(ev, 2); this.end(); } }
        if (ev.t > 300) this.end(true);
        break;
      case 'rift': {
        if (ev.obj) ev.obj.children[0].rotation.z += dt * 2;
        if (dist < 22 && ev.wave === 0) { ev.wave = 1; this.riftWave(ev); }
        if (ev.wave > 0 && ev.enemies.length === 0) {
          if (ev.wave < 3) { ev.wave++; this.riftWave(ev); }
          else { this.reward(ev, 3); g.vfx.shockwave(ev.pos.clone().add(new THREE.Vector3(0, 3, 0)), 10, 0xffffff, 0.8, true); audio.play('ult'); this.end(); }
        }
        if (ev.t > 400 || (ev.wave > 0 && dist > 120)) this.end(true);
        break;
      }
      case 'merchant':
        if (ev.t > 240 && dist > 60) this.end();
        break;
    }
  }
  private riftWave(ev: ActiveEvent) {
    const g = this.game;
    const list = ['abyss_spawn', 'abyss_caster', ...REGION_ENEMIES[this.regionIdx].slice(0, 2)];
    const n = 2 + ev.wave;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = ev.pos.clone().add(new THREE.Vector3(Math.cos(a) * 5, 0, Math.sin(a) * 5)); p.y = g.terrain.getHeight(p.x, p.z);
      const id = ev.wave === 3 && i === 0 ? REGION_ELITES[this.regionIdx] : list[Math.floor(Math.random() * list.length)];
      const e = g.spawnEnemy(id, p, this.level() + 1); e.state = 'chase'; e.leashR = 60; e.tags.push('event'); ev.enemies.push(e);
      g.vfx.pillar(p, 5, 1.2, 0xff2060, 0.6);
    }
    events.emit('toast', `Fenda Corrompida — onda ${ev.wave}/3`);
    audio.play('magic', 0.7, 0.5);
  }
  private reward(ev: ActiveEvent, tier: number) {
    const g = this.game;
    const p = ev.kind === 'ambush' ? g.player.pos.clone().add(g.player.forward().multiplyScalar(2.5)) : ev.pos.clone();
    p.y = g.terrain.getHeight(p.x, p.z);
    g.spawnChest(p, tier, `ev_${this.serial++}_${Date.now()}`, this.level());
    g.data.count('events');
    audio.play('quest');
    events.emit('toast', 'Evento concluído! Uma recompensa apareceu.', 'quest');
  }
  end(fail = false) {
    const ev = this.active; if (!ev) return;
    if (ev.obj) { if (ev.kind === 'merchant') this.game.despawnWanderer(); else ev.obj.removeFromParent(); }
    ev.marker?.removeFromParent();
    if (fail) { for (const e of ev.enemies) if (!e.dead) { e.leashR = 10; } events.emit('toast', 'O evento terminou.'); }
    this.active = null;
    this.game.eventMarker = null;
  }
}
