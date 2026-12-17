import { PlayerData } from './PlayerData';
import { GearItem, STACKS, gearValue, upgradeCost, ENCHANT_COST, Element, RECIPES, Recipe, randomGear, WeaponItem } from '../data/items';
import { RNG, hashStr } from '../core/math';
import { todayKey } from './Quests';
import { events } from '../core/Events';
import { audio } from '../audio/Audio';

export const SHOP_STACKS: Record<string, string[]> = {
  general: ['potion', 'honeybread', 'stew', 'ore_iron', 'wood', 'hide', 'herb_green'],
  rare: ['potion', 'potion_big', 'elixir_stam', 'tonic_fury', 'tonic_iron', 'ore_silver', 'crystal', 'ess_flame', 'ess_frost', 'ess_storm', 'ess_shadow'],
  wander: ['potion_big', 'aether_shard', 'ess_aether', 'abyss_core', 'herb_light'],
};
export const MAX_UPGRADE = 10;

export class Economy {
  constructor(public data: PlayerData) {}
  stackPrice(id: string) { return Math.max(5, Math.round(STACKS[id].value * 2)); }
  sellPrice(g: GearItem) { return Math.round(gearValue(g) * 0.35); }
  stackSell(id: string) { return Math.max(1, Math.round(STACKS[id].value * 0.5)); }
  /** Gear stock rotates daily, seeded by date + shop id. */
  shopGear(shop: string, region: number) {
    const day = todayKey();
    const key = shop + region;
    const cur = this.data.shopStock[key];
    if (cur && cur.day === day) return cur.items;
    const rng = new RNG(hashStr(day + key));
    const n = shop === 'rare' ? 5 : shop === 'wander' ? 3 : 4;
    const items: GearItem[] = [];
    const lvl = Math.max(this.data.level, 1);
    for (let i = 0; i < n; i++) items.push(randomGear(rng, lvl + (shop === 'rare' ? 3 : 0), region, shop === 'rare' ? 0.35 : shop === 'wander' ? 0.6 : 0.05));
    this.data.shopStock[key] = { day, items };
    return items;
  }
  gearPrice(g: GearItem) { return Math.round(gearValue(g) * 1.6); }
  buyStack(id: string, n = 1) {
    const p = this.stackPrice(id) * n;
    if (this.data.gold < p) return this.fail('Ouro insuficiente.');
    this.data.gold -= p; this.data.addStack(id, n); audio.play('coin'); return true;
  }
  buyGear(shop: string, region: number, uid: string) {
    const items = this.shopGear(shop, region);
    const i = items.findIndex((g) => g.uid === uid); if (i < 0) return false;
    const g = items[i]; const p = this.gearPrice(g);
    if (this.data.gold < p) return this.fail('Ouro insuficiente.');
    this.data.gold -= p; items.splice(i, 1); this.data.addGear(g); audio.play('coin'); return true;
  }
  sellGear(uid: string) {
    if (this.data.isEquipped(uid)) return this.fail('Desequipe o item antes de vender.');
    const g = this.data.gear.find((x) => x.uid === uid); if (!g) return false;
    this.data.removeGear(uid); this.data.gold += this.sellPrice(g); audio.play('coin'); return true;
  }
  sellStack(id: string, n = 1) {
    if (STACKS[id].type === 'key') return this.fail('Itens-chave não podem ser vendidos.');
    if (!this.data.removeStack(id, n)) return false;
    this.data.gold += this.stackSell(id) * n; audio.play('coin'); return true;
  }
  canUpgrade(g: GearItem) {
    if (g.upgrade >= MAX_UPGRADE) return false;
    const c = upgradeCost(g);
    return this.data.gold >= c.gold && this.data.hasStack(c.mat, c.qty);
  }
  upgrade(uid: string) {
    const g = this.data.gear.find((x) => x.uid === uid); if (!g) return false;
    if (g.upgrade >= MAX_UPGRADE) return this.fail('Nível máximo atingido.');
    const c = upgradeCost(g);
    if (this.data.gold < c.gold) return this.fail('Ouro insuficiente.');
    if (!this.data.hasStack(c.mat, c.qty)) return this.fail(`Precisa de ${c.qty}× ${STACKS[c.mat].name}.`);
    this.data.gold -= c.gold; this.data.removeStack(c.mat, c.qty); g.upgrade++;
    audio.play('slam', 0.6); audio.play('levelup', 0.4);
    events.emit('upgraded', g); events.emit('equipChanged');
    return true;
  }
  enchant(uid: string, el: Element) {
    const g = this.data.gear.find((x) => x.uid === uid) as WeaponItem; if (!g || g.kind !== 'weapon') return false;
    const c = ENCHANT_COST[el];
    if (this.data.gold < c.gold) return this.fail('Ouro insuficiente.');
    if (!this.data.hasStack(c.mat, c.qty)) return this.fail(`Precisa de ${c.qty}× ${STACKS[c.mat].name}.`);
    this.data.gold -= c.gold; this.data.removeStack(c.mat, c.qty); g.enchant = el;
    audio.play('magic'); events.emit('equipChanged'); events.emit('enchanted', g);
    return true;
  }
  recipes(station: 'smith' | 'alchemy') { return RECIPES.filter((r) => r.station === station && (r.minChapter ?? 0) <= this.data.chapter); }
  canCraft(r: Recipe) { return this.data.gold >= r.gold && Object.entries(r.needs).every(([id, n]) => this.data.hasStack(id, n)); }
  craft(r: Recipe) {
    if (!this.canCraft(r)) return this.fail('Materiais ou ouro insuficientes.');
    this.data.gold -= r.gold;
    for (const [id, n] of Object.entries(r.needs)) this.data.removeStack(id, n);
    const o = r.out();
    if (o.stack) this.data.addStack(o.stack[0], o.stack[1]);
    if (o.gear) this.data.addGear(o.gear);
    audio.play(r.station === 'smith' ? 'slam' : 'magic', 0.6);
    this.data.count('crafted');
    return true;
  }
  /** Dismantle gear into materials. */
  salvage(uid: string) {
    if (this.data.isEquipped(uid)) return this.fail('Desequipe o item antes de desmontar.');
    const g = this.data.gear.find((x) => x.uid === uid); if (!g) return false;
    this.data.removeGear(uid);
    const n = 1 + g.rarity + Math.floor(g.upgrade / 2);
    this.data.addStack(g.ilvl < 14 ? 'ore_iron' : g.ilvl < 28 ? 'ore_silver' : 'aether_shard', g.ilvl < 28 ? n : Math.max(1, Math.floor(n / 2)));
    if (g.rarity >= 3) this.data.addStack('crystal', g.rarity - 1);
    audio.play('break', 0.5);
    return true;
  }
  private fail(msg: string) { events.emit('toast', msg, 'error'); audio.play('error'); return false; }
}
