import { RNG } from '../core/math';

export type WeaponType = 'katana' | 'dual' | 'long' | 'great';
export type ArmorSlot = 'head' | 'body' | 'hands' | 'feet' | 'trinket';
export type Element = 'flame' | 'frost' | 'storm' | 'shadow' | 'aether';
export const RARITY_NAMES = ['Comum', 'Incomum', 'Raro', 'Épico', 'Lendário', 'Mítico'];
export const RARITY_COLORS = ['#b8b8b8', '#6ad36a', '#4aa8ff', '#c070ff', '#ffb830', '#ff4a5a'];
export const WEAPON_TYPE_NAMES: Record<WeaponType, string> = { katana: 'Katana', dual: 'Espadas Duplas', long: 'Espada Longa', great: 'Espadão' };
export const SLOT_NAMES: Record<ArmorSlot, string> = { head: 'Elmo', body: 'Peitoral', hands: 'Manoplas', feet: 'Botas', trinket: 'Amuleto' };
export const ELEMENT_NAMES: Record<Element, string> = { flame: 'Chama', frost: 'Geada', storm: 'Tempestade', shadow: 'Sombra', aether: 'Éter' };
export const ELEMENT_COLORS: Record<Element, number> = { flame: 0xff6a20, frost: 0x80d8ff, storm: 0xb080ff, shadow: 0x9020c0, aether: 0x40ffe0 };
export const ELEMENT_DESC: Record<Element, string> = {
  flame: 'Golpes incendeiam o alvo (dano contínuo por 3s).',
  frost: 'Golpes desaceleram inimigos e causam +30% de dano de postura.',
  storm: '25% de chance de um raio encadeado atingir inimigos próximos.',
  shadow: 'Golpes roubam 3% do dano causado como vida.',
  aether: '+25% de dano em habilidades e +20% de dano de postura.',
};
export const PERKS: Record<string, { name: string; desc: string }> = {
  lifeleaf: { name: 'Seiva Vital', desc: 'Cada golpe recupera 1% da vida máxima.' },
  frostnova: { name: 'Nova Hibernal', desc: 'Ataques carregados liberam uma nova de gelo em área.' },
  sunfire: { name: 'Fogo Solar', desc: 'A cada 5 golpes, uma explosão solar atinge a área.' },
  shadowstep: { name: 'Passo Sombrio', desc: 'Esquivas perfeitas reduzem recargas de habilidades em 30%.' },
  radiant: { name: 'Lâmina Radiante', desc: 'O último golpe do combo dispara uma onda de luz.' },
  aetherheart: { name: 'Coração do Éter', desc: '+15% de dano, golpes recuperam vigor e a cada 5 golpes uma onda etérea.' },
  bloodthirst: { name: 'Sede de Sangue', desc: 'Matar um inimigo recupera 8% da vida.' },
  tempest: { name: 'Tempestuoso', desc: '+15% de velocidade de ataque.' },
  colossus: { name: 'Colosso', desc: '+40% de dano de postura.' },
};

export interface WeaponItem { uid: string; kind: 'weapon'; type: WeaponType; name: string; rarity: number; ilvl: number; atk: number; crit: number; upgrade: number; enchant: Element | null; perk: string | null; model: number }
export interface ArmorItem { uid: string; kind: 'armor'; slot: ArmorSlot; name: string; rarity: number; ilvl: number; def: number; hp: number; bonus: Partial<Record<'str' | 'dex' | 'vig' | 'end' | 'arc', number>>; upgrade: number; set: string }
export type GearItem = WeaponItem | ArmorItem;

export interface StackDef { id: string; name: string; desc: string; type: 'consumable' | 'material' | 'key'; value: number; icon: string; color: string; rarity: number }
export const STACKS: Record<string, StackDef> = {};
const S = (id: string, name: string, type: StackDef['type'], value: number, icon: string, color: string, rarity: number, desc: string) => (STACKS[id] = { id, name, type, value, icon, color, rarity, desc });
S('potion', 'Poção de Vida', 'consumable', 25, '⚗', '#ff5a6a', 0, 'Recupera 40% da vida.');
S('potion_big', 'Grande Poção de Vida', 'consumable', 80, '⚗', '#ff2a4a', 2, 'Recupera 85% da vida.');
S('elixir_stam', 'Elixir de Vigor', 'consumable', 60, '⚗', '#6aff8a', 1, 'Regeneração de vigor +60% por 90s.');
S('tonic_fury', 'Tônico da Fúria', 'consumable', 90, '⚗', '#ff9a2a', 2, 'Dano +25% por 90s.');
S('tonic_iron', 'Tônico de Ferro', 'consumable', 90, '⚗', '#9ab0c8', 2, 'Defesa +30% e postura +30% por 90s.');
S('stew', 'Ensopado do Caçador', 'consumable', 30, '🍲', '#d89a5a', 0, 'Recupera 30% da vida ao longo de 10s.');
S('honeybread', 'Pão de Mel', 'consumable', 15, '🍞', '#e8c070', 0, 'Recupera 15% da vida ao longo de 6s.');
S('ore_iron', 'Minério de Ferro', 'material', 8, '◆', '#a0a0a8', 0, 'Usado para aprimorar armas (+1 a +4).');
S('ore_silver', 'Minério de Prata-Lunar', 'material', 25, '◆', '#d0e0ff', 2, 'Usado para aprimorar armas (+5 a +7).');
S('aether_shard', 'Fragmento de Éter', 'material', 60, '✦', '#40ffe0', 3, 'Usado para aprimorar armas (+8 a +10).');
S('hide', 'Couro Curtido', 'material', 6, '▤', '#b08050', 0, 'Material de armaduras.');
S('wood', 'Madeira Antiga', 'material', 4, '▥', '#8a6a3a', 0, 'Material de fabricação.');
S('crystal', 'Cristal Ressonante', 'material', 20, '◇', '#80e8ff', 1, 'Material de fabricação.');
S('herb_green', 'Erva Verdejante', 'material', 5, '❀', '#6ad36a', 0, 'Ingrediente de poções.');
S('herb_frost', 'Flor-de-Gelo', 'material', 8, '❀', '#a0e0ff', 1, 'Ingrediente de elixires.');
S('herb_sun', 'Cardo Solar', 'material', 8, '❀', '#ffc040', 1, 'Ingrediente de tônicos.');
S('herb_shadow', 'Musgo Sombrio', 'material', 10, '❀', '#9060c0', 1, 'Ingrediente de tônicos.');
S('herb_light', 'Lírio Celeste', 'material', 12, '❀', '#fff0a0', 2, 'Ingrediente de poções raras.');
S('ess_flame', 'Essência de Chama', 'material', 40, '♦', '#ff6a20', 2, 'Encantamento de Chama.');
S('ess_frost', 'Essência de Geada', 'material', 40, '♦', '#80d8ff', 2, 'Encantamento de Geada.');
S('ess_storm', 'Essência de Tempestade', 'material', 40, '♦', '#b080ff', 2, 'Encantamento de Tempestade.');
S('ess_shadow', 'Essência de Sombra', 'material', 40, '♦', '#9020c0', 2, 'Encantamento de Sombra.');
S('ess_aether', 'Essência de Éter', 'material', 60, '♦', '#40ffe0', 3, 'Encantamento de Éter.');
S('sigil_grove', 'Sigilo do Bosque', 'material', 300, '✪', '#6ad36a', 4, 'Relíquia do Guardião do Bosque.');
S('sigil_frost', 'Sigilo Hibernal', 'material', 300, '✪', '#80d8ff', 4, 'Relíquia do Tirano Congelado.');
S('sigil_sun', 'Sigilo Solar', 'material', 300, '✪', '#ffb830', 4, 'Relíquia do Colosso de Bronze.');
S('sigil_hollow', 'Sigilo Oco', 'material', 300, '✪', '#c070ff', 4, 'Relíquia da Rainha Oca.');
S('sigil_light', 'Sigilo da Luz', 'material', 300, '✪', '#fff0a0', 4, 'Relíquia da Última Sentinela.');
S('abyss_core', 'Núcleo Abissal', 'material', 200, '✹', '#ff4a5a', 4, 'Extraído das profundezas do Labirinto. Forja itens míticos.');
S('heart_life', 'Coração de Éter: Vida', 'key', 0, '❤', '#6ad36a', 4, 'Uma das cinco relíquias que selam a corrupção.');
S('heart_frost', 'Coração de Éter: Gelo', 'key', 0, '❤', '#80d8ff', 4, 'Uma das cinco relíquias que selam a corrupção.');
S('heart_flame', 'Coração de Éter: Chama', 'key', 0, '❤', '#ff6a20', 4, 'Uma das cinco relíquias que selam a corrupção.');
S('heart_shadow', 'Coração de Éter: Sombra', 'key', 0, '❤', '#c070ff', 4, 'Uma das cinco relíquias que selam a corrupção.');
S('heart_light', 'Coração de Éter: Luz', 'key', 0, '❤', '#fff0a0', 4, 'Uma das cinco relíquias que selam a corrupção.');
S('order_seal', 'Selo da Ordem', 'key', 0, '⚜', '#ffd070', 3, 'O emblema da Ordem da Lâmina Etérea. Prova de quem você é.');
S('lab_key', 'Chave do Labirinto', 'key', 0, '⚿', '#ff8a5a', 3, 'Abre o Portal do Labirinto Abissal.');

const WNAMES: Record<WeaponType, string[]> = {
  katana: ['Katana', 'Lâmina Curva', 'Tachi'], dual: ['Lâminas Gêmeas', 'Presas Gêmeas', 'Adagas Duplas'],
  long: ['Espada Longa', 'Lâmina Bastarda', 'Espada de Cavaleiro'], great: ['Espadão', 'Montante', 'Lâmina Colossal'],
};
const ADJ = [['Gasta', 'Simples', 'Velha'], ['de Ferro', 'Afiada', 'do Patrulheiro'], ['de Aço Celeste', 'do Vigia', 'Temperada'], ['Rúnica', 'do Crepúsculo', 'Ressonante'], ['Ancestral', 'Lendária', 'Primordial'], ['Ascendida', 'Abissal', 'do Fim dos Tempos']];
const WEAPON_BASE: Record<WeaponType, { atk: number; crit: number }> = { katana: { atk: 1.0, crit: 0.12 }, dual: { atk: 0.72, crit: 0.1 }, long: { atk: 1.1, crit: 0.06 }, great: { atk: 1.55, crit: 0.04 } };
let uidCounter = Date.now() % 100000;
export const newUid = () => 'i' + (uidCounter++).toString(36) + Math.floor(Math.random() * 1e6).toString(36);

export function rollRarity(rng: RNG, luck = 0) {
  const r = rng.next() - luck;
  return r < 0.02 ? 4 : r < 0.1 ? 3 : r < 0.3 ? 2 : r < 0.6 ? 1 : 0;
}
export function makeWeapon(type: WeaponType, rarity: number, ilvl: number, rng: RNG, opts: Partial<WeaponItem> = {}): WeaponItem {
  const b = WEAPON_BASE[type];
  const atk = Math.round((14 + ilvl * 3.2) * (1 + rarity * 0.18) * b.atk);
  const name = `${rng.pick(WNAMES[type])} ${rng.pick(ADJ[Math.min(rarity, 5)])}`;
  const perkPool = ['bloodthirst', 'tempest', 'colossus'];
  return { uid: newUid(), kind: 'weapon', type, name, rarity, ilvl, atk, crit: b.crit + rarity * 0.015, upgrade: 0, enchant: null, perk: rarity >= 4 ? rng.pick(perkPool) : null, model: Math.floor(rng.next() * 3), ...opts };
}
const ARMOR_SETS = [
  { set: 'viajante', name: 'do Viajante', bonus: 'vig' },
  { set: 'bosque', name: 'do Guardião do Bosque', bonus: 'vig' },
  { set: 'gelo', name: 'de Peles de Gelofrio', bonus: 'end' },
  { set: 'sol', name: 'dos Véus de Solcinza', bonus: 'dex' },
  { set: 'oco', name: 'das Placas Ocas', bonus: 'str' },
  { set: 'ceu', name: 'das Vestes Celestes', bonus: 'arc' },
  { set: 'ordem', name: 'da Ordem Etérea', bonus: 'str' },
];
const SLOT_BASE: Record<ArmorSlot, string> = { head: 'Elmo', body: 'Peitoral', hands: 'Manoplas', feet: 'Botas', trinket: 'Amuleto' };
export function makeArmor(slot: ArmorSlot, rarity: number, ilvl: number, setIdx: number, rng: RNG): ArmorItem {
  const s = ARMOR_SETS[Math.min(setIdx, ARMOR_SETS.length - 1)];
  const slotMul = { head: 0.7, body: 1.3, hands: 0.6, feet: 0.7, trinket: 0.3 }[slot];
  const def = Math.round((4 + ilvl * 1.4) * (1 + rarity * 0.2) * slotMul);
  const hp = slot === 'trinket' ? Math.round((10 + ilvl * 4) * (1 + rarity * 0.25)) : Math.round(ilvl * 1.5 * (1 + rarity * 0.1));
  const bonus: any = {}; if (rarity >= 1) bonus[s.bonus] = Math.ceil(rarity * (1 + ilvl / 20));
  if (rarity >= 3) bonus[rng.pick(['str', 'dex', 'vig', 'end', 'arc'])] = (bonus.x || 0) + rarity - 1;
  return { uid: newUid(), kind: 'armor', slot, name: `${SLOT_BASE[slot]} ${s.name}`, rarity, ilvl, def, hp, bonus, upgrade: 0, set: s.set };
}
export function regionSetIdx(region: number) { return region + 1; }
export function randomGear(rng: RNG, ilvl: number, region: number, luck = 0): GearItem {
  const rarity = rollRarity(rng, luck);
  if (rng.chance(0.5)) return makeWeapon(rng.pick(['katana', 'dual', 'long', 'great'] as WeaponType[]), rarity, ilvl, rng);
  return makeArmor(rng.pick(['head', 'body', 'hands', 'feet', 'trinket'] as ArmorSlot[]), rarity, ilvl, regionSetIdx(region), rng);
}
export function gearValue(g: GearItem) { return Math.round((20 + g.ilvl * 6) * Math.pow(2.1, g.rarity) * (1 + g.upgrade * 0.25)); }
export function weaponAtk(w: WeaponItem) { return Math.round(w.atk * (1 + w.upgrade * 0.09)); }
export function armorDef(a: ArmorItem) { return Math.round(a.def * (1 + a.upgrade * 0.1)); }
export function upgradeCost(g: GearItem) {
  const lv = g.upgrade;
  const mat = lv < 4 ? 'ore_iron' : lv < 7 ? 'ore_silver' : 'aether_shard';
  return { mat, qty: lv < 4 ? lv + 2 : lv < 7 ? lv - 2 : lv - 6, gold: Math.round(80 * (lv + 1) * (1 + g.rarity * 0.6)) };
}
export const ENCHANT_COST: Record<Element, { mat: string; qty: number; gold: number }> = {
  flame: { mat: 'ess_flame', qty: 3, gold: 400 }, frost: { mat: 'ess_frost', qty: 3, gold: 400 }, storm: { mat: 'ess_storm', qty: 3, gold: 400 },
  shadow: { mat: 'ess_shadow', qty: 3, gold: 400 }, aether: { mat: 'ess_aether', qty: 3, gold: 800 },
};
export interface Recipe { id: string; name: string; station: 'smith' | 'alchemy'; needs: Record<string, number>; gold: number; out: () => { stack?: [string, number]; gear?: GearItem }; minChapter?: number }
const rr = () => new RNG(Math.floor(Math.random() * 1e9));
export const RECIPES: Recipe[] = [
  { id: 'r_potion', name: 'Poção de Vida', station: 'alchemy', needs: { herb_green: 2 }, gold: 5, out: () => ({ stack: ['potion', 1] }) },
  { id: 'r_potion_big', name: 'Grande Poção de Vida', station: 'alchemy', needs: { herb_green: 2, herb_light: 1 }, gold: 30, out: () => ({ stack: ['potion_big', 1] }) },
  { id: 'r_elixir', name: 'Elixir de Vigor', station: 'alchemy', needs: { herb_frost: 2, herb_green: 1 }, gold: 20, out: () => ({ stack: ['elixir_stam', 1] }) },
  { id: 'r_fury', name: 'Tônico da Fúria', station: 'alchemy', needs: { herb_sun: 2, herb_shadow: 1 }, gold: 30, out: () => ({ stack: ['tonic_fury', 1] }) },
  { id: 'r_iron', name: 'Tônico de Ferro', station: 'alchemy', needs: { herb_frost: 1, ore_iron: 2 }, gold: 30, out: () => ({ stack: ['tonic_iron', 1] }) },
  { id: 'r_stew', name: 'Ensopado do Caçador', station: 'alchemy', needs: { hide: 1, herb_green: 1 }, gold: 5, out: () => ({ stack: ['stew', 2] }) },
  { id: 'r_katana', name: 'Katana de Aço Celeste (Rara)', station: 'smith', needs: { ore_iron: 6, wood: 2 }, gold: 250, out: () => ({ gear: makeWeapon('katana', 2, 10, rr()) }) },
  { id: 'r_dual', name: 'Lâminas Gêmeas Temperadas (Raras)', station: 'smith', needs: { ore_iron: 6, hide: 2 }, gold: 250, out: () => ({ gear: makeWeapon('dual', 2, 10, rr()) }) },
  { id: 'r_long', name: 'Espada Longa do Vigia (Rara)', station: 'smith', needs: { ore_iron: 6, wood: 2 }, gold: 250, out: () => ({ gear: makeWeapon('long', 2, 10, rr()) }) },
  { id: 'r_great', name: 'Montante Temperado (Raro)', station: 'smith', needs: { ore_iron: 9, wood: 3 }, gold: 300, out: () => ({ gear: makeWeapon('great', 2, 10, rr()) }) },
  { id: 'r_epic_any', name: 'Arma Rúnica (Épica, tipo aleatório)', station: 'smith', needs: { ore_silver: 6, crystal: 4 }, gold: 1200, out: () => ({ gear: makeWeapon(rr().pick(['katana', 'dual', 'long', 'great'] as WeaponType[]), 3, 24, rr()) }), minChapter: 2 },
  { id: 'r_armor_frost', name: 'Peitoral de Peles de Gelofrio', station: 'smith', needs: { hide: 6, herb_frost: 2 }, gold: 400, out: () => ({ gear: makeArmor('body', 2, 14, 2, rr()) }), minChapter: 2 },
  { id: 'r_armor_sun', name: 'Peitoral dos Véus de Solcinza', station: 'smith', needs: { hide: 6, herb_sun: 3, ore_silver: 2 }, gold: 700, out: () => ({ gear: makeArmor('body', 3, 22, 3, rr()) }), minChapter: 3 },
  { id: 'r_amulet', name: 'Amuleto Ressonante', station: 'smith', needs: { crystal: 3, ore_silver: 1 }, gold: 500, out: () => ({ gear: makeArmor('trinket', 3, 20, 5, rr()) }), minChapter: 2 },
  { id: 'r_order_body', name: 'Peitoral da Ordem Etérea (Lendário)', station: 'smith', needs: { sigil_grove: 1, sigil_frost: 1, aether_shard: 3 }, gold: 3000, out: () => ({ gear: makeArmor('body', 4, 40, 6, rr()) }), minChapter: 4 },
  { id: 'r_order_head', name: 'Elmo da Ordem Etérea (Lendário)', station: 'smith', needs: { sigil_sun: 1, aether_shard: 2 }, gold: 2500, out: () => ({ gear: makeArmor('head', 4, 40, 6, rr()) }), minChapter: 4 },
  { id: 'r_order_hands', name: 'Manoplas da Ordem Etérea (Lendárias)', station: 'smith', needs: { sigil_hollow: 1, aether_shard: 2 }, gold: 2500, out: () => ({ gear: makeArmor('hands', 4, 40, 6, rr()) }), minChapter: 5 },
  { id: 'r_order_feet', name: 'Botas da Ordem Etérea (Lendárias)', station: 'smith', needs: { sigil_light: 1, aether_shard: 2 }, gold: 2500, out: () => ({ gear: makeArmor('feet', 4, 40, 6, rr()) }), minChapter: 6 },
  { id: 'r_mythic', name: 'Arma Ascendida (Mítica, tipo aleatório)', station: 'smith', needs: { abyss_core: 3, aether_shard: 5 }, gold: 8000, out: () => { const w = makeWeapon(rr().pick(['katana', 'dual', 'long', 'great'] as WeaponType[]), 5, 50, rr()); return { gear: w }; } },
];
