import { GearItem, WeaponItem, ArmorItem, ArmorSlot, STACKS, makeWeapon, makeArmor, weaponAtk, armorDef } from '../data/items';
import { SKILL_TREE } from '../data/skills';
import { RNG } from '../core/math';
import { events } from '../core/Events';

export type Attr = 'vig' | 'end' | 'str' | 'dex' | 'arc';
export const ATTR_NAMES: Record<Attr, string> = { vig: 'Vitalidade', end: 'Resistência', str: 'Força', dex: 'Destreza', arc: 'Arcano' };
export const ATTR_DESC: Record<Attr, string> = {
  vig: '+14 de vida máxima por ponto.', end: '+5 de vigor máximo e +2% de regeneração por ponto.',
  str: '+2.5% de dano físico e +3% de dano de postura. Escala melhor com Espadões e Espadas Longas.',
  dex: '+2.5% de dano e +0.6% de crítico. Escala melhor com Katanas e Espadas Duplas.',
  arc: '+4% de dano de habilidades e +3% de energia suprema por ponto.',
};
export interface QuestState { id: string; stage: number; progress: number; done: boolean; tracked?: boolean }

export class PlayerData {
  name = 'Kael';
  level = 1; xp = 0; attrPoints = 0; skillPoints = 1;
  attrs: Record<Attr, number> = { vig: 5, end: 5, str: 5, dex: 5, arc: 5 };
  skills: Record<string, number> = {};
  equippedSkills: string[] = ['wave', '', ''];
  gear: GearItem[] = [];
  stacks: Record<string, number> = {};
  equipped: { weapon: string | null; head: string | null; body: string | null; hands: string | null; feet: string | null; trinket: string | null } = { weapon: null, head: null, body: null, hands: null, feet: null, trinket: null };
  gold = 150;
  quests: Record<string, QuestState> = {};
  flags: Record<string, any> = {};
  achievements: Record<string, number> = {}; // id -> timestamp unlocked
  counters: Record<string, number> = {};
  waypoints: string[] = [];
  chests: string[] = [];
  shards: string[] = [];
  chapter = 0;
  pos = { x: 205, y: 10, z: 160 };
  timeOfDay = 9;
  playtime = 0;
  dailyDate = ''; dailyQuests: string[] = []; dailyDone: string[] = [];
  labBest = 0; labFloor = 1;
  ngPlus = 0;
  hp = -1; stamina = -1;
  maxStaminaBonus = 0;
  bossKills: Record<string, number> = {};
  dungeonsCleared: Record<string, number> = {};
  shopStock: Record<string, { day: string; items: GearItem[] }> = {};
  checkpoint: { mode: 'world' | 'dungeon'; x: number; y: number; z: number; dungeon?: string; room?: number } | null = null;

  newGame(name: string) {
    this.name = name || 'Kael';
    const rng = new RNG(42);
    const w = makeWeapon('katana', 0, 1, rng, { name: 'Katana da Ordem Caída' });
    const body = makeArmor('body', 0, 1, 0, rng);
    const feet = makeArmor('feet', 0, 1, 0, rng);
    this.gear.push(w, body, feet);
    this.equipped.weapon = w.uid; this.equipped.body = body.uid; this.equipped.feet = feet.uid;
    this.stacks = { potion: 3, honeybread: 2, order_seal: 1 };
  }
  // ---------- derived stats ----------
  weapon(): WeaponItem | null { return (this.gear.find((g) => g.uid === this.equipped.weapon) as WeaponItem) || null; }
  armorPieces(): ArmorItem[] { return (['head', 'body', 'hands', 'feet', 'trinket'] as ArmorSlot[]).map((s) => this.gear.find((g) => g.uid === (this.equipped as any)[s]) as ArmorItem).filter(Boolean); }
  totalAttr(a: Attr) { let v = this.attrs[a]; for (const p of this.armorPieces()) v += p.bonus[a] || 0; return v; }
  rank(id: string) { return this.skills[id] || 0; }
  maxHp() {
    let hp = 120 + this.totalAttr('vig') * 14 + this.level * 6;
    for (const p of this.armorPieces()) hp += p.hp;
    return Math.round(hp * (1 + this.rank('g_iron') * 0.1));
  }
  maxStamina() { return Math.round(90 + this.totalAttr('end') * 5 + this.maxStaminaBonus); }
  staminaRegen() { return 30 * (1 + this.totalAttr('end') * 0.02 + this.rank('g_breath') * 0.15); }
  defense() { let d = 0; for (const p of this.armorPieces()) d += armorDef(p); return d; }
  attack() {
    const w = this.weapon();
    const base = w ? weaponAtk(w) : 8;
    const t = w?.type ?? 'katana';
    const s = this.totalAttr('str'), d = this.totalAttr('dex');
    const scale = t === 'great' ? s * 0.035 + d * 0.012 : t === 'long' ? s * 0.028 + d * 0.02 : t === 'katana' ? d * 0.03 + s * 0.018 : d * 0.035 + s * 0.012;
    return base * (1 + scale) * (1 + this.rank('b_sharp') * 0.08);
  }
  critChance() { const w = this.weapon(); return (w?.crit ?? 0.05) + this.totalAttr('dex') * 0.006 + this.rank('b_crit') * 0.05; }
  postureMul() { return 1 + this.totalAttr('str') * 0.03; }
  skillMul() { return 1 + this.totalAttr('arc') * 0.04 + this.rank('a_affinity') * 0.12; }
  cooldownMul() { return 1 - this.rank('a_cool') * 0.1; }
  xpToNext() { return Math.round(80 * Math.pow(this.level, 1.55) + 40); }
  // ---------- progression ----------
  addXp(n: number) {
    this.xp += Math.round(n);
    let leveled = false;
    while (this.xp >= this.xpToNext() && this.level < 60) {
      this.xp -= this.xpToNext(); this.level++; this.attrPoints += 3; this.skillPoints += 1; leveled = true;
      events.emit('levelup', this.level);
    }
    return leveled;
  }
  canUnlock(id: string) {
    const n = SKILL_TREE.find((s) => s.id === id); if (!n) return false;
    if (this.rank(id) >= n.max) return false;
    if (this.skillPoints < 1) return false;
    if (n.req && this.rank(n.req) < 1) return false;
    if (n.minLevel && this.level < n.minLevel) return false;
    return true;
  }
  unlock(id: string) {
    if (!this.canUnlock(id)) return false;
    this.skills[id] = this.rank(id) + 1; this.skillPoints--;
    const n = SKILL_TREE.find((s) => s.id === id)!;
    if (n.active) {
      const ult = ['dance', 'fortress', 'judgement'].includes(n.active);
      if (ult) this.equippedSkills[2] = n.active;
      else if (!this.equippedSkills[1]) this.equippedSkills[1] = n.active;
      else if (!this.equippedSkills[0]) this.equippedSkills[0] = n.active;
    }
    events.emit('skillUnlocked', id);
    return true;
  }
  knownActives() { const l = ['wave']; for (const n of SKILL_TREE) if (n.active && this.rank(n.id) > 0) l.push(n.active); return l; }
  // ---------- inventory ----------
  addStack(id: string, n = 1) { if (!STACKS[id]) return; this.stacks[id] = (this.stacks[id] || 0) + n; events.emit('itemGained', id, n); }
  hasStack(id: string, n = 1) { return (this.stacks[id] || 0) >= n; }
  removeStack(id: string, n = 1) { if (!this.hasStack(id, n)) return false; this.stacks[id] -= n; if (this.stacks[id] <= 0) delete this.stacks[id]; return true; }
  addGear(g: GearItem) { this.gear.push(g); events.emit('gearGained', g); }
  removeGear(uid: string) {
    for (const k of Object.keys(this.equipped) as (keyof PlayerData['equipped'])[]) if (this.equipped[k] === uid) return false;
    const i = this.gear.findIndex((g) => g.uid === uid); if (i < 0) return false;
    this.gear.splice(i, 1); return true;
  }
  equip(uid: string) {
    const g = this.gear.find((x) => x.uid === uid); if (!g) return;
    if (g.kind === 'weapon') this.equipped.weapon = uid; else (this.equipped as any)[g.slot] = uid;
    events.emit('equipChanged');
  }
  unequip(slot: ArmorSlot) { (this.equipped as any)[slot] = null; events.emit('equipChanged'); }
  isEquipped(uid: string) { return Object.values(this.equipped).includes(uid); }
  count(key: string, n = 1) { this.counters[key] = (this.counters[key] || 0) + n; events.emit('counter', key, this.counters[key]); }
  toJSON() { const o: any = {}; for (const k of Object.keys(this)) o[k] = (this as any)[k]; return o; }
  static fromJSON(o: any) { const p = new PlayerData(); Object.assign(p, o); p.equipped = { ...new PlayerData().equipped, ...(o.equipped || {}) }; return p; }
}
