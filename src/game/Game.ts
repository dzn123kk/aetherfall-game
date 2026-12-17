import * as THREE from 'three';
import { Engine } from '../core/Engine';
import { Input } from '../core/Input';
import { Colliders } from '../core/Physics';
import { events } from '../core/Events';
import { settings } from '../core/Settings';
import { Terrain, CHUNK_SIZE } from '../world/Terrain';
import { World } from '../world/World';
import { Sky } from '../world/Sky';
import { Water } from '../world/Water';
import { Weather } from '../world/Weather';
import { WorldContent, CampDef } from '../world/Structures';
import { sharedUniforms } from '../world/Materials';
import { VFX } from '../combat/VFX';
import { CombatSystem, Env, Actor } from '../combat/Combat';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { Boss, BOSSES } from '../entities/Boss';
import { NPC } from '../entities/NPC';
import { ENEMIES } from '../data/enemies';
import { REGIONS, SETTLEMENTS, WAYPOINTS, DUNGEON_ENTRANCES, SPIRE } from '../data/world';
import { NPCS, NPCDef, DIALOGUES, DLine, QuestDef } from '../data/story';
import { STACKS } from '../data/items';
import { PlayerData } from '../rpg/PlayerData';
import { QuestManager, todayKey } from '../rpg/Quests';
import { Economy } from '../rpg/Economy';
import { StyleMeter } from '../combat/StyleMeter';
import { Online } from '../net/Online';
import { Save } from '../rpg/Save';
import { enemyLoot, LootResult } from '../rpg/Loot';
import { Dungeon, DUNGEONS, DungeonDef } from '../dungeon/Dungeon';
import { audio } from '../audio/Audio';
import { CameraRig } from './CameraRig';
import { WorldObjects } from './WorldObjects';
import { WorldEvents } from './WorldEvents';
import { clamp } from '../core/math';

/** Hooks the game needs from the user interface layer. */
export interface UIHooks {
  blocking(): boolean;
  previewing(): boolean;
  update(dt: number): void;
  showDialogue(lines: DLine[], done: () => void): void;
  openStation(kind: 'shop' | 'smith' | 'alchemy' | 'enchant' | 'wardrobe', shop?: string): void;
  showDeath(onRespawn: () => void): void;
  credits(onDone: () => void): void;
  loading(p: number, text: string): void;
  hideLoading(): void;
  titleVisible(v: boolean): void;
}

interface CampState { def: CampDef; enemies: Enemy[]; active: boolean; respawnAt: number }
export interface Interactable { pos: THREE.Vector3; label: string; act: () => void; r: number }

const HEART_IDS = ['heart_life', 'heart_frost', 'heart_flame', 'heart_shadow', 'heart_light'];
const _v = new THREE.Vector3();

export class Game {
  engine: Engine;
  input: Input;
  data = new PlayerData();
  terrain = new Terrain();
  worldColliders = new Colliders();
  dungeonColliders = new Colliders();
  world!: World; sky!: Sky; water!: Water; weather!: Weather; structures!: WorldContent;
  vfx: VFX; combat: CombatSystem;
  envRef: { current: Env };
  worldEnv: Env; dungeonEnv: Env;
  player!: Player;
  enemies: Enemy[] = [];
  bosses: Boss[] = [];
  npcs: NPC[] = [];
  quests: QuestManager;
  economy: Economy;
  objects!: WorldObjects;
  worldEvents!: WorldEvents;
  cam: CameraRig;
  ui!: UIHooks;
  mode: 'boot' | 'title' | 'world' | 'dungeon' = 'boot';
  dungeon: Dungeon | null = null;
  time = 0; realTime = 0;
  inCombat = false;
  region = 0;
  underwater = false;
  waveWorld = new THREE.Vector3(); waveT = 0; witchTime = 0;
  eventMarker: THREE.Vector3 | null = null;
  camps = new Map<string, CampState>();
  raid: { enemies: Enemy[]; spawned: number; total: number; t: number } | null = null;
  interactTarget: Interactable | null = null;
  autosaveT = 0; campT = 0; slowT = 0; markerT = 0;
  damageFx = 0;
  wanderer: NPC | null = null;
  talkingTo: NPC | null = null;
  deathT = -1;
  returnPos = new THREE.Vector3();
  style = new StyleMeter();
  online = new Online(this);
  started = false;
  titleT = 0;

  constructor(container: HTMLElement) {
    this.engine = new Engine(container);
    this.input = new Input(this.engine.canvas);
    this.vfx = new VFX(this.engine.scene);
    this.worldEnv = {
      ground: (x, z, y) => Math.max(this.terrain.getHeight(x, z), this.worldColliders.platformHeight(x, z, y)),
      water: (x, z) => this.terrain.waterLevelAt(x, z),
      colliders: this.worldColliders, indoor: false,
    };
    this.dungeonEnv = {
      ground: (x, z, y) => Math.max(0, this.dungeonColliders.platformHeight(x, z, y)),
      water: () => -1000, colliders: this.dungeonColliders, indoor: true,
    };
    this.envRef = { current: this.worldEnv };
    this.combat = new CombatSystem(this.engine.scene, this.vfx, this.envRef);
    this.quests = new QuestManager(this.data);
    this.economy = new Economy(this.data);
    this.cam = new CameraRig(this);
    this.bindEvents();
  }
  get env() { return this.envRef.current; }
  get colliders() { return this.dungeon ? this.dungeonColliders : this.worldColliders; }
  get camYaw() { return this.cam.yaw; }
  uiBlocking() { return this.ui?.blocking() ?? false; }
  activeBoss() { return this.bosses.find((b) => !b.dead) ?? null; }

  // ------------------------------------------------------------------ boot
  async init(onProgress: (p: number, t: string) => void) {
    onProgress(0.02, 'Moldando os cinco reinos...');
    await this.terrain.generate((p) => onProgress(0.05 + p * 0.6, 'Moldando os cinco reinos...'));
    onProgress(0.68, 'Erguendo céus e águas...');
    await tick();
    const scene = this.engine.scene;
    this.sky = new Sky(scene);
    this.water = new Water(scene, this.terrain.heightTex);
    this.weather = new Weather(scene);
    this.weather.onThunder = () => audio.play('thunder', 0.8);
    onProgress(0.74, 'Plantando florestas...');
    await tick();
    this.world = new World(this.terrain, scene, this.worldColliders);
    onProgress(0.8, 'Construindo vilarejos e ruínas...');
    await tick();
    this.structures = new WorldContent(this.terrain, this.worldColliders, scene);
    this.objects = new WorldObjects(this);
    this.objects.buildWorld();
    this.worldEvents = new WorldEvents(this);
    onProgress(0.88, 'Despertando os habitantes...');
    await tick();
    for (const def of NPCS) this.addNPC(def);
    this.player = new Player(this);
    this.combat.add(this.player);
    this.player.rig.root.visible = false;
    onProgress(0.94, 'Carregando paisagem...');
    this.world.update(0, new THREE.Vector3(60, 0, 60), true);
    this.sky.applyShadowSettings();
    this.mode = 'title';
    onProgress(1, 'Pronto');
  }
  private addNPC(def: NPCDef) {
    const s = SETTLEMENTS.find((x) => x.id === def.settlement)!;
    const x = s.x + def.dx, z = s.z + def.dz;
    const n = new NPC(def, x, this.terrain.getHeight(x, z), z, this.engine.scene);
    this.npcs.push(n);
    return n;
  }

  // ------------------------------------------------------------------ game start / save
  startGame(loaded: PlayerData | null, name = 'Kael') {
    const isNew = !loaded;
    if (loaded) this.data = loaded; else { this.data = new PlayerData(); this.data.newGame(name); }
    this.quests.data = this.data; this.economy.data = this.data;
    if (this.dungeon) this.leaveDungeonInternal();
    this.clearWorldEnemies();
    for (const st of this.camps.values()) st.active = false;
    this.camps.clear();
    this.raid = null;
    this.worldEvents.end();
    this.player.name = this.data.name;
    this.player.refreshEquipment(); this.player.applyLook();
    this.player.resetVitals();
    if (this.data.hp > 0) this.player.hp = Math.min(this.player.maxHp, this.data.hp);
    this.player.rig.root.visible = true;
    this.player.dead = false; this.player.cutscene = false; this.player.lockTarget = null;
    if (this.player.mounted) this.player.dismount();
    for (const w of WAYPOINTS) this.structures.setWaypointActive(w.id, this.data.waypoints.includes(w.id));
    this.objects.refreshNodes();
    this.sky.time = this.data.timeOfDay;
    this.mode = 'world';
    this.envRef.current = this.worldEnv;
    this.setWorldVisible(true);
    this.started = true;
    this.ui.titleVisible(false);
    let spawn: THREE.Vector3;
    if (isNew) spawn = this.shoreSpawn();
    else spawn = new THREE.Vector3(this.data.pos.x, this.terrain.getHeight(this.data.pos.x, this.data.pos.z) + 0.5, this.data.pos.z);
    this.player.spawnAt(spawn);
    this.player.facing = isNew ? Math.atan2(190 - spawn.x, 170 - spawn.z) : 0;
    this.cam.snapBehind(this.player.facing);
    this.cam.target.copy(spawn);
    this.world.update(0, spawn, true);
    this.region = -1;
    this.updateRegion(true);
    this.quests.refreshDailies();
    this.quests.autoStartMain();
    this.quests.refreshPassive();
    this.quests.checkAchievements();
    // resume raid if saved mid-raid
    const tr = this.quests.active().find((a) => a.s.kind === 'raid');
    if (tr) this.startRaid(Math.max(1, (tr.s.count ?? 6) - tr.st.progress));
    this.updateNpcVisibility();
    this.input.wantPointerLock = true;
    audio.resume();
    this.style.reset();
    setTimeout(() => this.dailyLogin(), isNew ? 20000 : 2500);
    if (isNew) {
      this.player.cutscene = true;
      setTimeout(() => this.cinematicDialogue(DIALOGUES.intro, () => { this.quests.autoStartMain(); this.saveGame(); }), 900);
    }
    this.saveGame();
  }
  private shoreSpawn() {
    const ang = Math.atan2(170, 190);
    for (let d = 20; d < 300; d += 1.5) {
      const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
      const h = this.terrain.getHeight(x, z);
      if (h > this.terrain.waterLevelAt(x, z) + 0.6 && d > 60) return new THREE.Vector3(x + Math.cos(ang) * 4, this.terrain.getHeight(x + Math.cos(ang) * 4, z + Math.sin(ang) * 4) + 0.2, z + Math.sin(ang) * 4);
    }
    return new THREE.Vector3(205, this.terrain.getHeight(205, 160), 160);
  }
  /** Daily login reward with a 7-day streak. */
  dailyLogin() {
    if (!this.started) return;
    const d = this.data, today = todayKey();
    if (d.flags.lastLogin === today) return;
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yKey = todayKey(y);
    d.flags.loginStreak = d.flags.lastLogin === yKey ? Math.min(7, (d.flags.loginStreak || 0) + 1) : 1;
    d.flags.lastLogin = today;
    const st = d.flags.loginStreak as number;
    const gold = 80 + st * 40 + d.level * 5, tokens = st >= 7 ? 6 : st >= 4 ? 3 : 1;
    d.gold += gold; d.flags.arenaTokens = (d.flags.arenaTokens || 0) + tokens;
    if (st >= 3) d.addStack('potion', 2);
    events.emit('banner', `Recompensa diária · Dia ${st}`, `+${gold} ouro · +${tokens} Fichas da Arena${st >= 3 ? ' · +2 Poções' : ''}${st < 7 ? ' · Volte amanhã!' : ' · Sequência máxima!'}`, 'quest');
    audio.play('chest', 0.7);
    this.saveGame();
  }
  saveGame() {
    if (!this.started) return false;
    const p = this.dungeon ? this.returnPos : this.player.pos;
    this.data.pos = { x: p.x, y: p.y, z: p.z };
    this.data.timeOfDay = this.sky.time;
    this.data.hp = this.player.hp;
    const ok = Save.write(this.data);
    if (ok) events.emit('saved');
    return ok;
  }

  // ------------------------------------------------------------------ events
  private bindEvents() {
    events.on('actorKilled', (a: Actor) => this.onActorKilled(a));
    events.on('playerDied', () => { this.deathT = 0; this.player.lockTarget = null; });
    events.on('parry', () => this.style.add(14, 'parry'));
    events.on('styleRank', (r: number) => { if (r === 6) this.data.count('styleSSS'); });
    events.on('perfectDodge', () => this.style.add(16, 'pdodge'));
    events.on('playerHurt', (d: number) => { this.style.hurt(); this.damageFx = Math.min(1, this.damageFx + 0.25 + d / Math.max(1, this.player.maxHp)); });
    events.on('levelup', (lvl: number) => {
      if (!this.started) return;
      this.player.resetVitals();
      this.vfx.pillar(this.player.pos, 8, 1.6, 0xffe080, 1.2);
      this.vfx.emit(this.player.center(), 50, 0xffe080, { speed: 5, up: 6, life: 1.2, size: 0.35 });
      audio.play('levelup');
      events.emit('banner', `Nível ${lvl}`, '+3 pontos de atributo · +1 ponto de habilidade', 'level');
      this.quests.checkAchievements();
      this.saveGame();
    });
    events.on('questDone', (q: QuestDef, r: QuestDef['rewards']) => {
      audio.play('quest');
      events.emit('banner', q.type === 'main' ? 'Capítulo Concluído' : 'Missão Concluída', `${q.name} · +${r.xp} XP · +${r.gold} ouro`, 'quest');
      this.updateNpcVisibility();
      this.saveGame();
    });
    events.on('questStage', (id: string, _stage: number, s: { kind: string; count?: number }) => {
      void id;
      if (s.kind === 'raid') this.startRaid(s.count ?? 6);
    });
    events.on('achievement', (a: { name: string; gold: number }) => { audio.play('levelup', 0.6, 1.3); events.emit('toast', `Conquista: ${a.name} (+${a.gold} ouro)`, 'achievement'); });
    window.addEventListener('beforeunload', () => this.saveGame());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.saveGame(); });
  }
  private onActorKilled(a: Actor) {
    if (!(a instanceof Enemy)) return;
    const e = a;
    const elite = !!e.def.elite || e.miniboss;
    const sm = this.style.rewardMul();
    this.style.add(elite ? 16 : 7, 'kill');
    const xp = Math.round(e.def.xp * (1 + (e.level - 1) * 0.16) * (elite ? 3 : 1) * e.xpMul * (1 + this.data.ngPlus * 0.5) * sm);
    this.data.addXp(xp);
    events.emit('xpGain', xp);
    const loot = enemyLoot(e.def.id, e.level, this.dungeon ? this.dungeonRegion() : this.region, this.data.ngPlus * 0.1, elite);
    loot.gold = Math.round(loot.gold * sm);
    this.grantLoot(loot, true);
    this.data.count('kills');
    if (elite) this.data.count('eliteKills');
    this.player.energy = Math.min(100, this.player.energy + (elite ? 18 : 6));
    if (e.tags.includes('raid') && this.raid) this.quests.progress('raid', 'raid', 1);
  }
  grantLoot(l: LootResult, quiet = false) {
    this.data.gold += l.gold;
    for (const [id, n] of l.stacks) if (n > 0 && STACKS[id]) this.data.addStack(id, n);
    for (const g of l.gear) this.data.addGear(g);
    events.emit('loot', l, quiet);
    if (l.gold > 0) audio.play('coin', quiet ? 0.3 : 0.7);
  }
  private dungeonRegion() {
    const id = this.dungeon?.def.id;
    return id === 'crystal' ? 1 : id === 'prison' ? 2 : id === 'castle' ? 3 : id === 'sanctuary' ? 4 : id === 'temple' ? 0 : 4;
  }

  // ------------------------------------------------------------------ spawning API (used by dungeon/boss/events)
  spawnEnemy(id: string, pos: THREE.Vector3, level: number, opts: { miniboss?: boolean; scaleMul?: number } = {}) {
    const def = ENEMIES[id] ?? ENEMIES.bandit;
    const p = pos.clone();
    p.y = this.env.ground(p.x, p.z, p.y + 3);
    const e = new Enemy(this, def, Math.max(1, Math.round(level)), p, opts);
    this.enemies.push(e);
    this.combat.add(e);
    return e;
  }
  removeEnemy(e: Enemy) {
    e.dispose(); this.combat.remove(e);
    const i = this.enemies.indexOf(e); if (i >= 0) this.enemies.splice(i, 1);
    if (this.player.lockTarget === e) this.player.lockTarget = null;
  }
  spawnBoss(id: string, pos: THREE.Vector3, ascended: boolean) {
    const b = new Boss(this, BOSSES[id], pos.clone(), { ascended });
    this.bosses.push(b);
    this.combat.add(b);
    audio.setTheme(b.def.music ?? 'boss');
    events.emit('bossStart', b);
    events.emit('banner', b.def.name, b.def.title + (ascended ? ' · Ascendido' : ''), 'boss');
    // cinematic framing of the entrance
    const f = new THREE.Vector3(this.player.pos.x - pos.x, 0, this.player.pos.z - pos.z).normalize();
    const camPos = pos.clone().addScaledVector(f, 7 + b.radius * 4).add(new THREE.Vector3(2, 1.5 + b.height * 0.4, 0));
    this.cam.cinematic(camPos, pos.clone().add(new THREE.Vector3(0, b.height * 0.6, 0)), 3.6);
    this.player.cutscene = true;
    setTimeout(() => { this.player.cutscene = false; this.player.lockTarget = b; }, 3600);
    return b;
  }
  spawnChest(pos: THREE.Vector3, tier: number, id: string, level: number, bossWeapon?: { type: any; name: string; perk: string }) {
    const p = pos.clone();
    if (this.dungeon) p.y = 0; else p.y = this.terrain.getHeight(p.x, p.z);
    return this.objects.addChest(p, tier, id, level, this.dungeon ? this.dungeonRegion() : this.region, !!this.dungeon, bossWeapon);
  }
  spawnShard(pos: THREE.Vector3, id: string) { this.objects.addShard(pos, id, !!this.dungeon); }
  setCheckpoint(pos: THREE.Vector3) {
    if (!this.dungeon) return;
    this.data.checkpoint = { mode: 'dungeon', x: pos.x, y: pos.y, z: pos.z, dungeon: this.dungeon.def.id };
  }
  nearestEnemy(pos: THREE.Vector3, range: number, facing: number): Actor | null {
    let best: Actor | null = null, bs = Infinity;
    for (const a of this.combat.actors) {
      if (a.team !== 'enemy' || a.dead) continue;
      const dx = a.pos.x - pos.x, dz = a.pos.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > range + a.radius) continue;
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - facing), Math.cos(Math.atan2(dx, dz) - facing)));
      const s = d + ang * 3;
      if (s < bs) { bs = s; best = a; }
    }
    return best;
  }
  spawnWanderer(pos: THREE.Vector3) {
    this.despawnWanderer();
    const def: NPCDef = { id: 'wanderer', name: 'Ossian, o Errante', title: 'Mercador Errante', role: 'merchant', settlement: 'elderbrook', dx: 0, dz: 0, spec: { skin: 0xd8b898, helmet: 'hood', coat: 0x5a3a6a, coat2: 0xe8c060, cape: 0x3a2a4a, bulk: 1.1 }, lines: ['Relíquias raras para quem pode pagar.', 'Hoje aqui, amanhã além das montanhas.'], shop: 'wander' };
    const n = new NPC(def, pos.x, pos.y, pos.z, this.engine.scene);
    this.npcs.push(n);
    this.wanderer = n;
    return n.root;
  }
  despawnWanderer() {
    if (!this.wanderer) return;
    this.wanderer.dispose();
    this.npcs.splice(this.npcs.indexOf(this.wanderer), 1);
    this.wanderer = null;
  }

  // ------------------------------------------------------------------ dungeons
  enterDungeon(id: string, floor = 1, ascended = false) {
    const fromWorld = !this.dungeon;
    if (fromWorld) {
      this.returnPos.copy(this.player.pos);
      const m = this.structures.entranceMarkers.get(id);
      if (m) { const f = _v.set(this.player.pos.x - m.x, 0, this.player.pos.z - m.z).normalize(); this.returnPos.set(m.x + f.x * 7, 0, m.z + f.z * 7); this.returnPos.y = this.terrain.getHeight(this.returnPos.x, this.returnPos.z) + 0.3; }
      if (this.player.mounted) this.player.dismount();
      this.saveGame();
    } else this.leaveDungeonInternal(false);
    this.clearWorldEnemies();
    this.worldEvents.end();
    this.setWorldVisible(false);
    this.mode = 'dungeon';
    this.dungeonColliders.clear();
    this.dungeon = new Dungeon(this, id, { floor, ascended });
    for (const b of this.dungeon.boxes) this.dungeonColliders.addBox(b);
    this.envRef.current = this.dungeonEnv;
    this.sky.indoor = true;
    this.sky.mesh.visible = false;
    const th = this.dungeon.theme;
    const fog = this.engine.scene.fog as THREE.Fog;
    fog.color.setHex(th.fog); fog.near = 18; fog.far = 95;
    this.engine.scene.background = new THREE.Color(th.fog);
    this.player.spawnAt(this.dungeon.spawnPoint);
    this.player.facing = 0; this.cam.snapBehind(0); this.cam.target.copy(this.player.pos);
    this.data.checkpoint = { mode: 'dungeon', x: this.dungeon.spawnPoint.x, y: 0, z: this.dungeon.spawnPoint.z, dungeon: id };
    const def = this.dungeon.def;
    events.emit('banner', def.name, id === 'labyrinth' ? `Andar ${floor}${floor % 5 === 0 ? ' · Guardião' : ''}` : def.subtitle + (ascended ? ' · Ascensão' : ''), 'region');
    audio.setTheme('dungeon');
    audio.play('door');
    if (id === 'labyrinth') this.data.labFloor = floor;
  }
  private leaveDungeonInternal(full = true) {
    if (!this.dungeon) return;
    for (const e of [...this.enemies]) this.removeEnemy(e);
    for (const b of this.bosses) { b.dispose(); this.combat.remove(b); }
    this.bosses = [];
    this.combat.clear();
    this.objects.clearDungeon();
    this.dungeon.dispose();
    this.dungeon = null;
    this.dungeonColliders.clear();
    if (full) this.data.checkpoint = null;
  }
  exitDungeon(success: boolean) {
    void success;
    this.leaveDungeonInternal();
    this.mode = 'world';
    this.envRef.current = this.worldEnv;
    this.sky.indoor = false;
    this.sky.mesh.visible = true;
    this.engine.scene.background = null;
    this.setWorldVisible(true);
    this.player.spawnAt(this.returnPos);
    this.world.update(0, this.returnPos, true);
    this.player.resetVitals();
    this.region = -1; this.updateRegion(true);
    audio.play('teleport');
    this.saveGame();
  }
  onBossDefeated(b: Boss, intermediate: boolean) {
    const d = this.data;
    d.bossKills[b.def.id] = (d.bossKills[b.def.id] || 0) + 1;
    const xp = Math.round(b.def.xp * (1 + d.ngPlus * 0.5) * (this.dungeon?.ascended ? 1.6 : 1));
    d.addXp(xp); d.gold += b.def.gold;
    this.combat.slowmo(0.18, 2.6);
    this.combat.shake(1.2);
    this.player.lockTarget = null;
    events.emit('bossEnd', b);
    if (!intermediate) { audio.setTheme('victory'); events.emit('banner', 'Inimigo Abatido', `${b.def.name} · +${xp} XP · +${b.def.gold} ouro`, 'boss'); }
    this.quests.checkAchievements();
  }
  onDungeonCleared(def: DungeonDef) {
    const d = this.data;
    const first = !d.dungeonsCleared[def.id];
    d.dungeonsCleared[def.id] = (d.dungeonsCleared[def.id] || 0) + 1;
    if (def.heart && !d.hasStack(def.heart)) { d.addStack(def.heart, 1); events.emit('banner', STACKS[def.heart].name, 'Um dos cinco Corações de Éter foi recuperado', 'heart'); }
    if (def.sigil) d.addStack(def.sigil, 1);
    events.emit('dungeonCleared', def.id);
    this.saveGame();
    if (def.id === 'sanctuary' && first) setTimeout(() => this.cinematicDialogue(DIALOGUES.aurelion_words), 4000);
    if (def.id === 'spire' && !d.flags.campaignDone) {
      setTimeout(() => this.cinematicDialogue(DIALOGUES.finale, () => {
        d.flags.campaignDone = true;
        this.ui.credits(() => { events.emit('toast', 'Conteúdo pós-campanha desbloqueado: Desafios Ascendidos, Labirinto Abissal e Ascensão (NG+) com Lyra.', 'main'); this.saveGame(); });
      }), 5000);
    }
  }
  startNGPlus() {
    const d = this.data;
    d.ngPlus++;
    for (const id of Object.keys(d.quests)) if (id.startsWith('mq_')) delete d.quests[id];
    for (const h of HEART_IDS) delete d.stacks[h];
    d.chapter = 0;
    d.flags.spireBetrayal = false;
    this.quests.autoStartMain();
    this.updateNpcVisibility();
    events.emit('banner', `Ascensão ${d.ngPlus}`, 'Os inimigos ficaram mais fortes. As recompensas, também.', 'level');
    audio.play('ult');
    this.saveGame();
  }

  // ------------------------------------------------------------------ dialogue & NPCs
  cinematicDialogue(lines: DLine[], onDone?: () => void) {
    this.player.cutscene = true;
    this.input.releasePointer();
    this.ui.showDialogue(lines, () => { this.player.cutscene = false; onDone?.(); });
  }
  talkTo(npc: NPC) {
    const id = npc.def.id;
    npc.talking = true; this.talkingTo = npc;
    const done = () => { npc.talking = false; this.talkingTo = null; };
    const ts = this.quests.talkStage(id);
    if (ts) {
      const lines = ts.s.dialogue ? DIALOGUES[ts.s.dialogue] : [{ s: npc.def.name, t: this.turnInLine(ts.q) }];
      this.cinematicDialogue(lines, () => { done(); this.quests.advance(ts.q.id); });
      return;
    }
    const side = this.quests.sideQuestsFor(id)[0];
    if (side) {
      this.cinematicDialogue([{ s: npc.def.name, t: side.desc, choices: [{ t: `Aceitar: ${side.name}`, action: 'accept:' + side.id }, { t: 'Agora não.' }] }], done);
      return;
    }
    const line = npc.def.lines[Math.floor(Math.random() * npc.def.lines.length)];
    const choices: { t: string; action?: string }[] = [];
    const role = npc.def.role;
    if (role === 'merchant') choices.push({ t: 'Ver mercadorias', action: 'shop:' + (npc.def.shop ?? 'general') });
    if (role === 'smith') choices.push({ t: 'Forja: aprimorar e fabricar', action: 'smith' });
    if (role === 'alchemist') choices.push({ t: 'Alquimia: preparar poções', action: 'alchemy' });
    if (role === 'enchanter') choices.push({ t: 'Encantar armas', action: 'enchant' });
    if (role === 'arena') choices.push({ t: `Entrar na Arena dos Ecos (recorde: onda ${this.data.flags.arenaBest ?? 0})`, action: 'arena' });
    if (role === 'tailor' || role === 'arena') choices.push({ t: 'Guarda-roupa: trocar visual', action: 'wardrobe' });
    if (role === 'innkeeper') choices.push({ t: 'Descansar até o amanhecer (recupera tudo)', action: 'rest' });
    if (id === 'lyra' && this.data.flags.campaignDone) choices.push({ t: `Iniciar Ascensão ${this.data.ngPlus + 1} (Novo Jogo+)`, action: 'ngplus' });
    if (choices.length) choices.push({ t: 'Até mais.' });
    this.cinematicDialogue([{ s: npc.def.name, t: line, choices: choices.length ? choices : undefined }], done);
  }
  private turnInLine(q: QuestDef) {
    return q.type === 'side' ? `Você conseguiu! Muito obrigado. Aceite isto como agradecimento.` : `Bom trabalho. Vamos em frente.`;
  }
  dialogueAction(a: string) {
    const [k, arg] = a.split(':');
    switch (k) {
      case 'accept': this.quests.start(arg); audio.play('quest', 0.5); break;
      case 'shop': this.ui.openStation('shop', arg); break;
      case 'smith': this.ui.openStation('smith'); break;
      case 'alchemy': this.ui.openStation('alchemy'); break;
      case 'enchant': this.ui.openStation('enchant'); break;
      case 'rest': this.sky.time = 7; this.player.resetVitals(); events.emit('toast', 'Você descansou até o amanhecer.'); this.saveGame(); break;
      case 'ngplus': this.startNGPlus(); break;
      case 'enter': this.enterDungeon(arg, 1, false); break;
      case 'enterAsc': this.enterDungeon(arg, 1, true); break;
      case 'arena': this.enterDungeon('arena', 1, false); break;
      case 'wardrobe': this.ui.openStation('wardrobe'); break;
      case 'labFloor': this.enterDungeon('labyrinth', parseInt(arg, 10) || 1); break;
    }
  }
  updateNpcVisibility() {
    for (const n of this.npcs) {
      const d = n.def;
      const vis = (d.minChapter === undefined || this.data.chapter >= d.minChapter) && (d.maxChapter === undefined || this.data.chapter <= d.maxChapter)
        && !(d.id === 'vesper' && this.data.flags.vesperGone);
      n.root.visible = vis; (n as any).hidden = !vis;
    }
  }
  private updateMarkers() {
    for (const n of this.npcs) {
      if ((n as any).hidden) continue;
      if (this.quests.talkStage(n.def.id)) n.setMarker('turnin');
      else if (this.quests.sideQuestsFor(n.def.id).length) n.setMarker('quest');
      else n.setMarker('');
    }
  }

  // ------------------------------------------------------------------ waypoints & map
  activateWaypoint(id: string) {
    if (this.data.waypoints.includes(id)) return;
    this.data.waypoints.push(id);
    this.structures.setWaypointActive(id, true);
    const w = WAYPOINTS.find((x) => x.id === id)!;
    audio.play('teleport', 0.8);
    this.vfx.pillar(new THREE.Vector3(w.x, this.terrain.getHeight(w.x, w.z), w.z), 14, 2, 0x80e0ff, 1.2);
    events.emit('banner', 'Santuário Ativado', w.name, 'waypoint');
    events.emit('waypoint');
    this.player.resetVitals();
    this.quests.checkAchievements();
    this.saveGame();
  }
  teleport(id: string) {
    if (!this.data.waypoints.includes(id) || this.dungeon) return false;
    if (this.inCombat) { events.emit('toast', 'Não é possível teletransportar em combate.', 'error'); audio.play('error'); return false; }
    const w = WAYPOINTS.find((x) => x.id === id)!;
    if (this.player.mounted) this.player.dismount();
    this.clearWorldEnemies();
    const p = new THREE.Vector3(w.x + 5, 0, w.z + 5); p.y = this.terrain.getHeight(p.x, p.z) + 0.3;
    this.player.spawnAt(p);
    this.player.facing = Math.atan2(w.x - p.x, w.z - p.z) + Math.PI;
    this.cam.snapBehind(this.player.facing + Math.PI);
    this.world.update(0, p, true);
    this.cam.target.copy(p);
    audio.play('teleport');
    this.vfx.pillar(p, 10, 1.6, 0x80e0ff, 1);
    this.saveGame();
    return true;
  }
  /** Where the tracked quest wants the player to go. */
  questTarget(): THREE.Vector3 | null {
    const tr = this.quests.tracked(); if (!tr) return null;
    const s = tr.s;
    if (s.kind === 'talk' && s.npc) { const n = this.npcs.find((x) => x.def.id === s.npc); return n ? n.pos : null; }
    if (s.kind === 'reach') return new THREE.Vector3(s.x, 0, s.z);
    if (s.kind === 'dungeon' && s.target) { const m = this.structures.entranceMarkers.get(s.target); return m ?? null; }
    if (s.kind === 'raid') return new THREE.Vector3(190, 0, 170);
    if (s.kind === 'kill' && s.target) {
      let best: THREE.Vector3 | null = null, bd = Infinity;
      for (const c of this.structures.camps) if (c.enemies.includes(s.target)) { const d = Math.hypot(c.x - this.player.pos.x, c.z - this.player.pos.z); if (d < bd) { bd = d; best = new THREE.Vector3(c.x, 0, c.z); } }
      return best;
    }
    if (s.kind === 'labfloor') return this.structures.entranceMarkers.get('labyrinth') ?? null;
    return null;
  }

  // ------------------------------------------------------------------ raid (prologue)
  startRaid(total: number) {
    this.raid = { enemies: [], spawned: 0, total, t: 2 };
    events.emit('banner', 'Ataque a Elderbrook', 'Defenda a vila dos bandidos', 'event');
    audio.play('roar', 0.6, 1.2);
  }
  private updateRaid(dt: number) {
    const r = this.raid; if (!r) return;
    r.enemies = r.enemies.filter((e) => !e.dead);
    if (!this.quests.active().some((a) => a.s.kind === 'raid')) { this.raid = null; return; }
    r.t -= dt;
    if (r.spawned < r.total && r.enemies.length < 3 && r.t <= 0) {
      const s = SETTLEMENTS[0];
      const a = Math.random() * Math.PI * 2;
      const x = s.x + Math.cos(a) * 40, z = s.z + Math.sin(a) * 40;
      const id = r.spawned % 3 === 2 ? 'bandit_archer' : 'bandit';
      const e = this.spawnEnemy(id, new THREE.Vector3(x, 0, z), 3);
      e.tags.push('raid'); e.state = 'chase'; e.leashR = 400; e.home.set(s.x, 0, s.z);
      r.enemies.push(e); r.spawned++; r.t = 1.2;
    }
  }

  // ------------------------------------------------------------------ camps
  private updateCamps() {
    if (this.dungeon) return;
    const p = this.player.pos;
    for (const c of this.structures.camps) {
      let st = this.camps.get(c.id);
      if (!st) { st = { def: c, enemies: [], active: false, respawnAt: 0 }; this.camps.set(c.id, st); }
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (!st.active) {
        if (d < 115 && this.time >= st.respawnAt) {
          st.active = true;
          const lvl = Math.max(c.level, Math.min(c.level + 3, this.data.level - 2));
          st.enemies = c.enemies.map((id, i) => {
            const a = (i / c.enemies.length) * Math.PI * 2;
            const e = this.spawnEnemy(id, new THREE.Vector3(c.x + Math.cos(a) * 5, 0, c.z + Math.sin(a) * 5), lvl);
            e.campId = c.id; e.facing = a + Math.PI;
            return e;
          });
        }
        continue;
      }
      const alive = st.enemies.filter((e) => !e.dead);
      if (alive.length === 0) {
        st.active = false; st.enemies = []; st.respawnAt = this.time + 480;
        this.data.count('campsCleared');
        const key = 'camp_' + c.id;
        if (!c.beast && this.data.flags[key] !== todayKey()) {
          this.data.flags[key] = todayKey();
          const pos = new THREE.Vector3(c.x + 2.5, 0, c.z + 2.5);
          this.spawnChest(pos, 1, `ev_camp_${c.id}_${todayKey()}`, c.level);
          events.emit('toast', 'Acampamento eliminado! Um baú de espólios apareceu.', 'quest');
        }
      } else if (d > 175 && !alive.some((e) => e.state !== 'idle' && e.state !== 'return')) {
        for (const e of st.enemies) if (!e.removed) this.removeEnemy(e);
        st.enemies = []; st.active = false;
      }
    }
  }
  clearWorldEnemies() {
    for (const e of [...this.enemies]) this.removeEnemy(e);
    for (const st of this.camps.values()) { st.enemies = []; st.active = false; }
    if (this.raid) { this.raid.spawned = Math.max(0, this.raid.spawned - this.raid.enemies.length); this.raid.enemies = []; }
  }
  private setWorldVisible(v: boolean) {
    this.world.setVisible(v);
    this.water.setVisible(v);
    this.structures.group.visible = v;
    this.objects.setWorldVisible(v);
    this.weather.points.visible = v;
    for (const n of this.npcs) n.root.visible = v && !(n as any).hidden;
  }

  // ------------------------------------------------------------------ region
  private updateRegion(force = false) {
    if (this.dungeon) return;
    const r = this.terrain.regionAt(this.player.pos.x, this.player.pos.z);
    const inTown = SETTLEMENTS.find((s) => Math.hypot(s.x - this.player.pos.x, s.z - this.player.pos.z) < s.r + 10);
    const theme = inTown ? 'village' : REGIONS[r].music;
    if (!this.inCombat && !this.activeBoss()) audio.setTheme(theme);
    if (r === this.region && !force) return;
    this.region = r;
    const reg = REGIONS[r];
    this.sky.setRegion(reg.fog, reg.sky);
    events.emit('banner', reg.name, reg.subtitle, 'region');
    events.emit('region', r);
  }

  // ------------------------------------------------------------------ interaction
  private findInteractable(): Interactable | null {
    const p = this.player.pos;
    let best: Interactable | null = null, bd = Infinity;
    const consider = (it: Interactable) => { const d = Math.hypot(it.pos.x - p.x, it.pos.z - p.z); if (d < it.r && Math.abs(it.pos.y - p.y) < 4 && d < bd) { bd = d; best = it; } };
    if (this.dungeon) {
      for (const it of this.dungeon.interactables) consider({ pos: it.pos, r: it.r, label: it.label, act: it.act });
    } else {
      for (const n of this.npcs) if (!(n as any).hidden) consider({ pos: n.pos, r: 3, label: `Falar com ${n.def.name}`, act: () => this.talkTo(n) });
      for (const w of WAYPOINTS) {
        const pos = new THREE.Vector3(w.x, this.terrain.getHeight(w.x, w.z), w.z);
        const active = this.data.waypoints.includes(w.id);
        consider({ pos, r: 5, label: active ? `Descansar no santuário (${w.name})` : `Ativar santuário: ${w.name}`, act: () => { if (active) { this.player.resetVitals(); audio.play('magic', 0.5); events.emit('toast', 'Vida e vigor restaurados. Jogo salvo.'); this.saveGame(); } else this.activateWaypoint(w.id); } });
      }
      for (const [id, m] of this.structures.entranceMarkers) consider({ pos: m, r: id === 'spire' ? 7 : 5.5, label: `Entrar: ${DUNGEONS[id].name}`, act: () => this.tryEnter(id) });
      for (const n of this.objects.nodes) if (!n.taken) consider({ pos: n.pos, r: 2.2, label: n.kind === 'herb' ? `Colher ${STACKS[n.item].name}` : `Minerar ${STACKS[n.item].name}`, act: () => this.objects.gather(n) });
    }
    for (const c of this.objects.chests) if (!c.opened && c.inDungeon === !!this.dungeon) consider({ pos: c.pos, r: 2.6, label: 'Abrir baú', act: () => this.objects.openChest(c) });
    return best;
  }
  private tryEnter(id: string) {
    const d = this.data;
    const def = DUNGEONS[id];
    if (this.inCombat) { events.emit('toast', 'Derrote os inimigos próximos antes de entrar.', 'error'); return; }
    if (id === 'labyrinth') {
      if (!d.hasStack('lab_key')) { events.emit('toast', 'O portal está selado. É preciso a Chave do Labirinto (Capítulo I).', 'error'); audio.play('error'); return; }
      const choices: { t: string; action?: string }[] = [{ t: 'Começar no andar 1', action: 'labFloor:1' }];
      if (d.labFloor > 1) choices.unshift({ t: `Continuar do andar ${d.labFloor}`, action: 'labFloor:' + d.labFloor });
      if (d.labBest >= 10) choices.push({ t: `Andar ${Math.floor(d.labBest / 5) * 5}`, action: 'labFloor:' + Math.floor(d.labBest / 5) * 5 });
      choices.push({ t: 'Voltar' });
      this.cinematicDialogue([{ s: def.name, t: `Um labirinto que muda a cada dia. Recorde: andar ${d.labBest}. Bênção diária: ${Math.max(0, 3 - (d.flags.labDailyDate === new Date().toISOString().slice(0, 10) ? d.flags.labDailyFloors || 0 : 0))}/3 andares restantes.`, choices }]);
      return;
    }
    if (id === 'spire') {
      const hearts = HEART_IDS.filter((h) => d.hasStack(h)).length;
      if (hearts < 5) { events.emit('toast', `Uma barreira de corrupção bloqueia a Espiral. Corações de Éter: ${hearts}/5`, 'error'); audio.play('error'); return; }
      if (!d.flags.spireBetrayal) {
        d.flags.spireBetrayal = true; d.flags.vesperGone = true; this.updateNpcVisibility();
        this.cinematicDialogue(DIALOGUES.spire_betrayal, () => this.enterDungeon('spire'));
        return;
      }
    }
    if (d.dungeonsCleared[id] && d.flags.campaignDone && id !== 'spire') {
      this.cinematicDialogue([{ s: def.name, t: 'Você já conquistou este lugar. Os ecos do guardião ainda ressoam aqui dentro...', choices: [{ t: 'Explorar novamente', action: 'enter:' + id }, { t: 'Desafio Ascendido (chefe fortalecido, arma mítica)', action: 'enterAsc:' + id }, { t: 'Voltar' }] }]);
      return;
    }
    if (d.dungeonsCleared[id] && id === 'spire' && d.flags.campaignDone) {
      this.cinematicDialogue([{ s: def.name, t: 'O coração da Espiral ainda pulsa, fraco.', choices: [{ t: 'Entrar', action: 'enter:spire' }, { t: 'Desafio Ascendido', action: 'enterAsc:spire' }, { t: 'Voltar' }] }]);
      return;
    }
    this.enterDungeon(id);
  }

  // ------------------------------------------------------------------ death
  private updateDeath(rdt: number) {
    if (this.deathT < 0) return;
    this.deathT += rdt;
    if (this.deathT > 2.2 && this.deathT - rdt <= 2.2) {
      this.input.releasePointer();
      this.ui.showDeath(() => this.respawn());
    }
  }
  respawn() {
    this.deathT = -1;
    if (this.dungeon?.def.id === 'arena') {
      const w = Math.max(0, (this.dungeon.arena?.wave ?? 1) - 1);
      this.exitDungeon(true);
      events.emit('banner', 'Fim do Desafio', `Você sobreviveu a ${w} onda${w === 1 ? '' : 's'} · Recorde: ${this.data.flags.arenaBest ?? 0}`, 'level');
      return;
    }
    const lost = Math.floor(this.data.gold * 0.05);
    this.data.gold -= lost;
    this.combat.clear();
    if (this.dungeon) {
      this.dungeon.resetAfterDeath();
      for (const e of [...this.enemies]) if (e.dead || e.removed) this.removeEnemy(e);
      for (const b of [...this.bosses]) { b.dispose(); this.combat.remove(b); }
      this.bosses = [];
      const cp = this.data.checkpoint;
      const p = cp && cp.mode === 'dungeon' ? new THREE.Vector3(cp.x, 0, cp.z) : this.dungeon.spawnPoint.clone();
      this.player.spawnAt(p);
      audio.setTheme('dungeon');
    } else {
      this.clearWorldEnemies();
      this.raid && (this.raid.t = 4);
      const dp = this.player.pos;
      let best = new THREE.Vector3(SETTLEMENTS[0].x + 4, 0, SETTLEMENTS[0].z + 4), bd = Infinity;
      for (const id of this.data.waypoints) { const w = WAYPOINTS.find((x) => x.id === id)!; const d = Math.hypot(w.x - dp.x, w.z - dp.z); if (d < bd) { bd = d; best = new THREE.Vector3(w.x + 5, 0, w.z + 5); } }
      best.y = this.terrain.getHeight(best.x, best.z) + 0.3;
      this.player.spawnAt(best);
      this.world.update(0, best, true);
    }
    this.player.resetVitals();
    this.player.invuln = 2;
    this.cam.target.copy(this.player.pos);
    events.emit('toast', lost > 0 ? `Você renasceu. Perdeu ${lost} de ouro.` : 'Você renasceu.');
    this.input.wantPointerLock = true;
  }

  // ------------------------------------------------------------------ main loop
  frame(rdt: number) {
    rdt = Math.min(rdt, 0.05);
    this.realTime += rdt;
    this.input.poll();
    this.ui?.update(rdt);
    if (this.mode === 'world' || this.mode === 'dungeon') {
      if (!this.uiBlocking() || this.player.cutscene) this.step(rdt);
      else if (this.ui.previewing()) { this.player.preview(rdt, this.realTime); this.vfx.update(rdt); this.updateSkyOnly(0); }
      else { this.vfx.update(0); this.updateSkyOnly(0); }
      this.cam.update(rdt);
      this.online.update(rdt);
      this.updateDeath(rdt);
    } else if (this.mode === 'title') this.titleFrame(rdt);
    this.postFx(rdt);
    this.engine.render(this.realTime);
    this.input.endFrame();
  }
  private updateSkyOnly(dt: number) {
    const viewDist = settings.viewDistance * CHUNK_SIZE;
    this.sky.update(dt, this.player.pos, this.engine.scene, this.realTime, viewDist);
    if (this.dungeon) { const fog = this.engine.scene.fog as THREE.Fog; fog.color.setHex(this.dungeon.theme.fog); fog.near = 18; fog.far = 95; }
  }
  private step(rdt: number) {
    const c = this.combat;
    c.updateTime(rdt);
    const dt = rdt * c.timeScale();
    this.time += dt;
    this.data.playtime += rdt;
    this.witchTime = Math.max(0, this.witchTime - rdt);
    this.style.update(rdt, this.inCombat);
    const edt = this.witchTime > 0 ? dt * 0.25 : dt;
    sharedUniforms.uTime.value += dt;
    sharedUniforms.uPlayerPos.value.copy(this.player.pos);
    const p = this.player;
    // lock-on
    if (this.input.pressed('lock') && !p.cutscene) this.toggleLock();
    if (p.lockTarget && (p.lockTarget.dead || p.lockTarget.pos.distanceTo(p.pos) > 38)) p.lockTarget = null;
    p.update(dt, this.time);
    for (const e of this.enemies) e.update(e.pos.distanceToSquared(p.pos) > 200 * 200 ? 0 : edt, this.time);
    for (const b of this.bosses) b.update(edt, this.time);
    for (const e of [...this.enemies]) if (e.removed) this.removeEnemy(e);
    c.update(dt);
    this.vfx.update(dt);
    this.objects.update(dt, this.time, p.pos);
    if (this.dungeon) this.dungeon.update(dt, this.time);
    else {
      this.world.update(rdt, p.pos);
      this.structures.cullDistance = Math.max(300, settings.viewDistance * CHUNK_SIZE);
      this.structures.update(dt, this.time, this.sky.night, this.engine.camera.position);
      for (const n of this.npcs) if (!(n as any).hidden) n.update(dt, (x, z) => this.terrain.getHeight(x, z), p.pos, n.def.role === 'villager' && !n.talking);
      this.worldEvents.update(dt);
      this.updateRaid(dt);
      this.campT -= rdt;
      if (this.campT <= 0) { this.campT = 0.5; this.updateCamps(); this.quests.reachCheck(p.pos.x, p.pos.z); this.updateRegion(); this.data.counters.maxAlt = Math.max(this.data.counters.maxAlt || 0, Math.round(p.pos.y)); }
      // spire barrier pulses with hearts collected
      const hearts = HEART_IDS.filter((h) => this.data.hasStack(h)).length;
      this.structures.spireBarrier.visible = hearts < 5;
      if (hearts < 5) { const dx = p.pos.x - SPIRE.x, dz = p.pos.z - SPIRE.z; const d = Math.hypot(dx, dz); if (d < 30 && d > 0.1) { p.pos.x = SPIRE.x + dx / d * 30; p.pos.z = SPIRE.z + dz / d * 30; if (Math.random() < 0.1) events.emit('toast', `A barreira repele você. Corações de Éter: ${hearts}/5`); } }
    }
    this.markerT -= rdt; if (this.markerT <= 0) { this.markerT = 1; this.updateMarkers(); }
    // sky / weather / water
    const indoor = !!this.dungeon;
    this.weather.update(dt, p.pos, indoor ? [] : REGIONS[this.region < 0 ? 0 : this.region].weather, indoor);
    this.sky.cloud = this.weather.cloudiness();
    this.sky.fogDensityMul = this.weather.fogMul();
    this.sky.corrupt = clamp(1 - Math.hypot(p.pos.x - SPIRE.x, p.pos.z - SPIRE.z) / 260, 0, 1) * (this.data.flags.campaignDone ? 0.2 : 1);
    this.updateSkyOnly(dt);
    if (!indoor) this.water.update(this.sky.sunDir, this.sky.fogColor, this.sky.night);
    // combat state & music
    const wasCombat = this.inCombat;
    this.inCombat = this.enemies.some((e) => !e.dead && e.state !== 'idle' && e.state !== 'return' && e.pos.distanceToSquared(p.pos) < 30 * 30) || !!this.activeBoss();
    if (this.inCombat && !wasCombat && !this.activeBoss()) audio.setTheme('combat');
    if (!this.inCombat && wasCombat) { if (this.dungeon) audio.setTheme('dungeon'); else this.updateRegion(); }
    audio.update(this.inCombat ? 1 : 0);
    const wk = this.weather.kind;
    audio.setAmbience(indoor ? 0.15 : wk === 'blizzard' || wk === 'sandstorm' ? 1 : 0.35, !indoor && (wk === 'rain' || wk === 'storm') ? (wk === 'storm' ? 1 : 0.6) : 0);
    // interaction
    this.interactTarget = p.cutscene || p.dead ? null : this.findInteractable();
    if (this.interactTarget && this.input.pressed('interact')) { this.input.consume('interact'); this.interactTarget.act(); }
    // autosave
    this.autosaveT += rdt;
    if (this.autosaveT > 60 && !this.inCombat && !p.dead) { this.autosaveT = 0; this.saveGame(); }
    // boss cleanup
    for (const b of [...this.bosses]) if (b.dead && b.stateT > 8) { b.dispose(); this.combat.remove(b); this.bosses.splice(this.bosses.indexOf(b), 1); }
  }
  toggleLock() {
    const p = this.player;
    if (p.lockTarget) { p.lockTarget = null; return; }
    const camF = this.cam.yaw;
    const fwd = Math.atan2(-Math.sin(camF), -Math.cos(camF));
    const t = this.nearestEnemy(p.pos, 28, fwd);
    if (t) { p.lockTarget = t; audio.play('ui', 0.4, 1.5); }
  }
  private postFx(rdt: number) {
    const u = this.engine.grade?.uniforms;
    if (!u) return;
    u.uTime.value = this.realTime;
    u.uSlow.value = this.combat.slowFx + (this.witchTime > 0 ? 0.6 : 0);
    this.damageFx = Math.max(0, this.damageFx - rdt * 1.5);
    const lowHp = this.started && this.player.hp < this.player.maxHp * 0.25 && !this.player.dead ? 0.35 + Math.sin(this.realTime * 5) * 0.15 : 0;
    u.uDamage.value = Math.max(this.damageFx, lowHp);
    u.uUnderwater.value = this.underwater ? 1 : 0;
    u.uSat.value = this.player?.dead ? 0.2 : 1.08 - (this.witchTime > 0 ? 0.5 : 0);
    if (this.waveT > 0) {
      this.waveT += rdt;
      _v.copy(this.waveWorld).project(this.engine.camera);
      u.uWaveCenter.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5);
      u.uWaveRadius.value = this.waveT * 1.3;
      u.uWaveStrength.value = 0.035 * Math.max(0, 1 - this.waveT / 0.7);
      if (this.waveT > 0.7) { this.waveT = 0; u.uWaveStrength.value = 0; }
    }
    this.vfx.setScale(this.engine.renderer.domElement.height);
  }
  private titleFrame(rdt: number) {
    this.titleT += rdt;
    const t = this.titleT * 0.04;
    const center = new THREE.Vector3(60, 0, 60);
    const cam = this.engine.camera;
    cam.position.set(center.x + Math.cos(t) * 150, 0, center.z + Math.sin(t) * 150);
    cam.position.y = Math.max(this.terrain.getHeight(cam.position.x, cam.position.z), 0) + 38;
    cam.lookAt(SPIRE.x, 45, SPIRE.z);
    if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    sharedUniforms.uTime.value += rdt;
    this.world.update(rdt, cam.position);
    this.sky.time = 17.6 + Math.sin(this.titleT * 0.05) * 0.4;
    this.sky.setRegion(REGIONS[0].fog, REGIONS[0].sky);
    this.sky.cloud = 0.3;
    this.sky.update(0, cam.position, this.engine.scene, this.realTime, settings.viewDistance * CHUNK_SIZE);
    this.water.update(this.sky.sunDir, this.sky.fogColor, this.sky.night);
    this.structures.update(rdt, this.realTime, this.sky.night, cam.position);
    this.vfx.update(rdt);
    audio.update(0);
  }
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
export const DUNGEON_LIST = DUNGEON_ENTRANCES;
