import { RNG } from '../core/math';
import { GearItem, makeWeapon, randomGear, WeaponType, STACKS } from '../data/items';
import { ENEMIES } from '../data/enemies';

export interface LootResult { gold: number; stacks: [string, number][]; gear: GearItem[] }
const REGION_HERB = ['herb_green', 'herb_frost', 'herb_sun', 'herb_shadow', 'herb_light'];
const REGION_ESS = ['ess_storm', 'ess_frost', 'ess_flame', 'ess_shadow', 'ess_aether'];

export function chestLoot(tier: number, level: number, region: number, luck: number, rng = new RNG(Math.floor(Math.random() * 1e9))): LootResult {
  const r: LootResult = { gold: 0, stacks: [], gear: [] };
  r.gold = Math.round((30 + level * 12) * (1 + tier * 0.9) * rng.range(0.8, 1.2));
  const nGear = tier === 0 ? (rng.chance(0.45) ? 1 : 0) : tier === 1 ? 1 : tier === 2 ? 1 + (rng.chance(0.4) ? 1 : 0) : tier === 3 ? 2 : 3;
  for (let i = 0; i < nGear; i++) r.gear.push(randomGear(rng, level + tier, region, luck + tier * 0.12));
  r.stacks.push([REGION_HERB[region], rng.int(1, 3)]);
  if (rng.chance(0.5 + tier * 0.1)) r.stacks.push([tier >= 2 ? 'potion_big' : 'potion', rng.int(1, 2)]);
  const ore = level < 14 ? 'ore_iron' : level < 28 ? 'ore_silver' : 'aether_shard';
  r.stacks.push([ore, rng.int(1, 2 + tier)]);
  if (tier >= 1 && rng.chance(0.4)) r.stacks.push(['crystal', rng.int(1, 2)]);
  if (tier >= 2 && rng.chance(0.55)) r.stacks.push([REGION_ESS[region], 1]);
  if (tier >= 3) r.stacks.push(['aether_shard', rng.int(1, 2)]);
  if (tier >= 4 && rng.chance(0.5)) r.stacks.push(['abyss_core', 1]);
  return r;
}

export function enemyLoot(defId: string, level: number, region: number, luck: number, elite: boolean, rng = new RNG(Math.floor(Math.random() * 1e9))): LootResult {
  const def = ENEMIES[defId];
  const r: LootResult = { gold: 0, stacks: [], gear: [] };
  if (!def) return r;
  r.gold = Math.round(def.gold * (1 + level * 0.12) * rng.range(0.7, 1.3) * (elite ? 3 : 1));
  for (const [id, p, a, b] of def.drops) if (STACKS[id] && rng.chance(p * (1 + luck))) r.stacks.push([id, rng.int(a, b)]);
  const gearChance = elite ? 0.85 : 0.06 + luck * 0.05;
  if (rng.chance(gearChance)) r.gear.push(randomGear(rng, level, region, luck + (elite ? 0.25 : 0)));
  if (elite && rng.chance(0.35)) r.stacks.push([REGION_ESS[region], 1]);
  return r;
}

export function bossWeapon(type: WeaponType, name: string, perk: string, level: number, ascended: boolean) {
  const rng = new RNG(Math.floor(Math.random() * 1e9));
  return makeWeapon(type, ascended ? 5 : 4, level + 2, rng, { name, perk });
}
