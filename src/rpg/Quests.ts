import { QUESTS, QuestDef, QStage, DAILY_TEMPLATES, DailyTemplate } from '../data/story';
import { ACHIEVEMENTS } from '../data/achievements';
import { PlayerData, QuestState } from './PlayerData';
import { events } from '../core/Events';
import { RNG, hashStr } from '../core/math';
import { randomGear, STACKS } from '../data/items';

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** Daily quests are built from templates seeded by the date. */
export function dailyDef(id: string, level: number): QuestDef | null {
  const tpl = DAILY_TEMPLATES.find((t) => 'daily_' + t.id === id);
  if (!tpl) return null;
  return {
    id, type: 'daily', name: tpl.name, desc: 'Missão diária. Renova à meia-noite.',
    stages: [{ text: `${tpl.name} (${tpl.count})`, kind: tpl.kind, target: tpl.target, count: tpl.count }],
    rewards: { xp: Math.round((60 + level * 40) * tpl.xp), gold: Math.round((50 + level * 25) * tpl.gold), items: [['aether_shard', level >= 20 ? 1 : 0], ['potion', 1]].filter((x) => (x[1] as number) > 0) as [string, number][] },
  };
}
export function questDef(id: string, level = 1): QuestDef | null {
  return QUESTS.find((q) => q.id === id) ?? (id.startsWith('daily_') ? dailyDef(id, level) : null);
}

export class QuestManager {
  constructor(public data: PlayerData) {
    events.on('actorKilled', (a: any) => {
      const def = a?.def; if (!def || a.team !== 'enemy') return;
      this.progress('kill', def.id, 1);
    });
    events.on('itemGained', () => this.refreshPassive());
    events.on('counter', (key: string) => { this.refreshCounters(key); this.checkAchievements(); });
    events.on('dungeonCleared', (id: string) => this.progress('dungeon', id, 1));
    events.on('upgraded', () => this.refreshPassive());
    events.on('waypoint', () => this.refreshPassive());
    events.on('shard', () => this.refreshPassive());
    events.on('labFloor', () => this.refreshPassive());
  }
  active(): { q: QuestDef; s: QStage; st: QuestState }[] {
    const out: { q: QuestDef; s: QStage; st: QuestState }[] = [];
    for (const st of Object.values(this.data.quests)) {
      if (st.done) continue;
      const q = questDef(st.id, this.data.level); if (!q) continue;
      const s = q.stages[st.stage]; if (!s) continue;
      out.push({ q, s, st });
    }
    const order = { main: 0, side: 1, daily: 2 } as const;
    return out.sort((a, b) => order[a.q.type] - order[b.q.type]);
  }
  tracked() {
    const list = this.active();
    return list.find((a) => a.st.tracked) ?? list[0] ?? null;
  }
  setTracked(id: string) { for (const st of Object.values(this.data.quests)) st.tracked = st.id === id; events.emit('questUpdate'); }
  isDone(id: string) { return !!this.data.quests[id]?.done; }
  isActive(id: string) { const s = this.data.quests[id]; return !!s && !s.done; }
  canStart(q: QuestDef) {
    if (this.data.quests[q.id]) return false;
    if (q.req?.quest && !this.isDone(q.req.quest)) return false;
    if (q.req?.chapter !== undefined && this.data.chapter < q.req.chapter) return false;
    return true;
  }
  start(id: string) {
    if (this.data.quests[id]) return;
    const q = questDef(id, this.data.level); if (!q) return;
    this.data.quests[id] = { id, stage: 0, progress: 0, done: false };
    if (q.type === 'daily') this.data.flags['dbase_' + id] = this.data.counters[q.stages[0].target!] || 0;
    events.emit('toast', `Nova missão: ${q.name}`, q.type === 'main' ? 'main' : 'quest');
    events.emit('questUpdate');
    this.onStageStart(q, this.data.quests[id]);
  }
  /** Auto-start main quests whose requirements are met. */
  autoStartMain() {
    for (const q of QUESTS) if (q.type === 'main' && this.canStart(q)) this.start(q.id);
  }
  sideQuestsFor(npc: string) { return QUESTS.filter((q) => q.type === 'side' && q.giver === npc && this.canStart(q)); }
  private onStageStart(q: QuestDef, st: QuestState) {
    const s = q.stages[st.stage];
    if (!s) return;
    st.progress = 0;
    this.refreshPassive();
    events.emit('questStage', q.id, st.stage, s);
  }
  advance(id: string) {
    const st = this.data.quests[id]; if (!st || st.done) return;
    const q = questDef(id, this.data.level)!;
    st.stage++;
    if (st.stage >= q.stages.length) return this.complete(q);
    events.emit('quest', 'stage');
    events.emit('questUpdate');
    this.onStageStart(q, st);
  }
  complete(q: QuestDef) {
    const st = this.data.quests[q.id];
    st.done = true;
    // consume collected items for turn-in quests
    for (const s of q.stages) if (s.kind === 'collect' && s.target && s.count) this.data.removeStack(s.target, s.count);
    const r = q.rewards;
    this.data.gold += r.gold;
    for (const [id, n] of r.items ?? []) if (STACKS[id]) this.data.addStack(id, n);
    if (r.gear === 'rare_weapon') this.data.addGear(randomGear(new RNG(Date.now()), this.data.level + 2, 0, 0.6));
    this.data.addXp(r.xp);
    if (q.type === 'main' && q.chapter !== undefined) this.data.chapter = Math.max(this.data.chapter, q.chapter + 1);
    if (q.type === 'side') this.data.count('sideQuests');
    if (q.type === 'daily') { this.data.dailyDone.push(q.id); this.data.count('dailies'); }
    events.emit('questDone', q, r);
    events.emit('questUpdate');
    this.autoStartMain();
    this.checkAchievements();
  }
  progress(kind: QStage['kind'], target: string, n: number) {
    for (const { q, s, st } of this.active()) {
      if (s.kind !== kind) continue;
      if (s.target && s.target !== target) continue;
      st.progress += n;
      events.emit('questUpdate');
      if (st.progress >= (s.count ?? 1)) this.advance(q.id);
    }
  }
  /** Stages whose progress derives from player state. */
  refreshPassive() {
    for (const { q, s, st } of this.active()) {
      let v = -1;
      if (s.kind === 'collect' && s.target) v = this.data.stacks[s.target] || 0;
      else if (s.kind === 'waypoints') v = this.data.waypoints.length;
      else if (s.kind === 'shards') v = this.data.shards.length;
      else if (s.kind === 'labfloor') v = this.data.labBest;
      else if (s.kind === 'upgrade') v = Math.max(0, ...this.data.gear.filter((g) => g.kind === 'weapon').map((g) => g.upgrade));
      if (v < 0) continue;
      if (v !== st.progress) { st.progress = v; events.emit('questUpdate'); }
      if (v >= (s.count ?? 1)) this.advance(q.id);
    }
  }
  refreshCounters(key: string) {
    for (const { q, s, st } of this.active()) {
      if (s.kind !== 'counter' || s.target !== key) continue;
      const base = this.data.flags['dbase_' + q.id] || 0;
      st.progress = (this.data.counters[key] || 0) - base;
      events.emit('questUpdate');
      if (st.progress >= (s.count ?? 1)) this.advance(q.id);
    }
  }
  reachCheck(x: number, z: number) {
    for (const { q, s } of this.active()) if (s.kind === 'reach' && Math.hypot(x - (s.x ?? 0), z - (s.z ?? 0)) < (s.r ?? 20)) this.advance(q.id);
  }
  /** Returns quest + dialogue id if talking to this npc advances a quest stage. */
  talkStage(npc: string) {
    for (const { q, s } of this.active()) if (s.kind === 'talk' && s.npc === npc) return { q, s };
    return null;
  }
  refreshDailies() {
    const key = todayKey();
    if (this.data.dailyDate === key) return false;
    // drop old dailies
    for (const id of Object.keys(this.data.quests)) if (id.startsWith('daily_')) delete this.data.quests[id];
    this.data.dailyDate = key; this.data.dailyDone = [];
    const rng = new RNG(hashStr(key + this.data.name));
    const pool: DailyTemplate[] = DAILY_TEMPLATES.filter((t) => t.id !== 'd_lab' || this.data.stacks.lab_key);
    const picked: DailyTemplate[] = [];
    while (picked.length < 3 && pool.length) picked.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
    this.data.dailyQuests = picked.map((t) => 'daily_' + t.id);
    if (this.data.chapter >= 1) for (const id of this.data.dailyQuests) this.start(id);
    return true;
  }
  checkAchievements() {
    for (const a of ACHIEVEMENTS) {
      if (this.data.achievements[a.id]) continue;
      if (a.check(this.data)) {
        this.data.achievements[a.id] = Date.now();
        this.data.gold += a.gold;
        events.emit('achievement', a);
      }
    }
  }
}
