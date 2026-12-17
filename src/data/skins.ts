import type { HumanSpec } from '../entities/Models';
import type { PlayerData } from '../rpg/PlayerData';

/** Cosmetic system: outfits, hair, blade trails and auras. Pure data + unlock rules. */
export interface Unlock { kind: 'free' | 'level' | 'boss' | 'tokens' | 'gold' | 'campaign' | 'arenaBest' | 'achievements'; n?: number; id?: string }
export interface Outfit { id: string; name: string; desc: string; spec: HumanSpec; unlock: Unlock }
export interface Cosmetic { id: string; name: string; color: number; unlock: Unlock }
export interface Look { outfit: string; hairStyle: NonNullable<HumanSpec['hairStyle']>; hair: number; trail: string; aura: string }

export const BASE_SPEC: HumanSpec = { skin: 0xf4d6bf, hair: 0xa8b4d0, hairStyle: 'spiky', coat: 0x24345e, coat2: 0xeae6dc, pants: 0x262a38, boots: 0x3a2c24, trim: 0xe0b850, scarf: 0x3ad0c8, eyes: 0x3a8ad0, cape: 0x1c2848, hero: true };

export const OUTFITS: Outfit[] = [
  { id: 'ordem', name: 'Cavaleiro da Ordem', desc: 'O uniforme da Ordem caída. Simples e honrado.', spec: {}, unlock: { kind: 'free' } },
  { id: 'escarlate', name: 'Andarilho Escarlate', desc: 'Capuz vermelho de quem viaja sem destino.', spec: { coat: 0x8a1c24, coat2: 0x2a2026, cape: 0x5a1018, scarf: 0xe8d8b0, trim: 0xd0a040, helmet: 'hood' }, unlock: { kind: 'free' } },
  { id: 'sombra_leve', name: 'Lâmina Noturna', desc: 'Tecidos escuros para caçar ao luar.', spec: { coat: 0x1a1a22, coat2: 0x34343e, pants: 0x14141a, cape: 0x0e0e14, scarf: 0x9a60ff, trim: 0x8a8aa0 }, unlock: { kind: 'level', n: 5 } },
  { id: 'verdejante', name: 'Guarda Verdejante', desc: 'Armadura de folhas e couro do Vale. Derrote o Guardião do Bosque.', spec: { coat: 0x2e5a2a, coat2: 0xd8d0a8, armor: 0x6a8a3a, cape: 0x3a6a2a, scarf: 0xa0e060, trim: 0xc0a050, pads: true }, unlock: { kind: 'boss', id: 'grovewarden' } },
  { id: 'lobo', name: 'Lobo do Norte', desc: 'Peles e elmo de chifres de Frosthold. Derrote Hrimvald.', spec: { coat: 0x5a4a3a, coat2: 0xe8e0d8, armor: 0x9ab0c8, cape: 0xe8f0ff, scarf: 0x80d8ff, trim: 0xc0d8f0, helmet: 'horned', pads: true }, unlock: { kind: 'boss', id: 'hrimvald' } },
  { id: 'solar', name: 'Lâmina Solar', desc: 'Sedas de Qadira bordadas a ouro. Derrote o Colosso.', spec: { coat: 0xd8a030, coat2: 0xf8f0d8, cape: 0xc84a2a, scarf: 0xff7040, trim: 0xffe080, helmet: 'turban', skin: 0xd8b090 }, unlock: { kind: 'boss', id: 'colossus' } },
  { id: 'lamento', name: 'Cavaleiro do Lamento', desc: 'Armadura amaldiçoada de Duskhollow. Olhos que brilham. Derrote Morwen.', spec: { coat: 0x2a1a34, coat2: 0x4a3a5a, armor: 0x3a2a4a, cape: 0x1a0a24, scarf: 0xc040ff, trim: 0x8a2a3a, eyes: 0xc060ff, eyeGlow: true, pads: true }, unlock: { kind: 'boss', id: 'morwen' } },
  { id: 'celeste', name: 'Paladino Celeste', desc: 'Placas brancas e ouro de Altocéu. Derrote Aurelion.', spec: { coat: 0xf0e8d8, coat2: 0xffffff, armor: 0xfff0c0, cape: 0x4a8ad8, scarf: 0x40e0ff, trim: 0xffd060, helmet: 'visor', pads: true }, unlock: { kind: 'boss', id: 'aurelion' } },
  { id: 'ronin', name: 'Ronin Cinzento', desc: 'Um errante sem senhor, com máscara de porcelana.', spec: { coat: 0x5a5a60, coat2: 0xb8b0a0, pants: 0x2a2a30, cape: 0x3a3a40, scarf: 0xd04040, trim: 0x8a8a8a, helmet: 'mask' }, unlock: { kind: 'gold', n: 2500 } },
  { id: 'campeao', name: 'Campeão da Arena', desc: 'Ouro e carmesim para quem domina a Arena dos Ecos.', spec: { coat: 0x9a1a1a, coat2: 0x2a1a14, armor: 0xd8a040, cape: 0x6a0a0a, scarf: 0xffc040, trim: 0xffd870, pads: true }, unlock: { kind: 'tokens', n: 40 } },
  { id: 'gladiador', name: 'Gladiador de Bronze', desc: 'Elmo fechado e placas de bronze polido.', spec: { coat: 0x5a3a1a, coat2: 0x8a6a3a, armor: 0xc08040, cape: 0x8a2a1a, trim: 0xffb060, helmet: 'helm', pads: true }, unlock: { kind: 'tokens', n: 80 } },
  { id: 'abismo', name: 'Arauto do Abismo', desc: 'Aço negro tocado pela corrupção. Conclua a campanha.', spec: { coat: 0x140a10, coat2: 0x3a1020, armor: 0x2a1a20, cape: 0x400818, scarf: 0xff2050, trim: 0xff3070, eyes: 0xff2050, eyeGlow: true, pads: true }, unlock: { kind: 'campaign' } },
  { id: 'lenda', name: 'Lenda do Éter', desc: 'Tecido tecido com luz pura. Alcance a onda 20 da Arena.', spec: { coat: 0x0a3a4a, coat2: 0xe0ffff, armor: 0x60e8ff, cape: 0x40c8ff, scarf: 0xffffff, trim: 0x80ffff, eyes: 0x80ffff, eyeGlow: true, pads: true, helmet: 'crown' }, unlock: { kind: 'arenaBest', n: 20 } },
  { id: 'colecionador', name: 'Colecionador de Glórias', desc: 'Para quem conquistou 15 conquistas.', spec: { coat: 0x2a4a3a, coat2: 0xf0e8c8, armor: 0xe8c060, cape: 0x1a3a2a, scarf: 0xe8c060, trim: 0xfff0a0, pads: true }, unlock: { kind: 'achievements', n: 15 } },
];

export const HAIR_STYLES: [Look['hairStyle'], string][] = [['spiky', 'Espetado'], ['short', 'Curto'], ['long', 'Longo'], ['bun', 'Coque'], ['none', 'Raspado']];
export const HAIR_COLORS: number[] = [0xa8b4d0, 0x2a2a3a, 0x6a3a1a, 0xe8d090, 0xc84a3a, 0xf0f0f0, 0x4a8ad8, 0x9a60ff, 0x40c890, 0xff80b0];

export const TRAILS: Cosmetic[] = [
  { id: 'weapon', name: 'Da arma (padrão)', color: -1, unlock: { kind: 'free' } },
  { id: 'azure', name: 'Azul Éter', color: 0x60d8ff, unlock: { kind: 'free' } },
  { id: 'gold', name: 'Ouro Real', color: 0xffd060, unlock: { kind: 'level', n: 8 } },
  { id: 'crimson', name: 'Carmesim', color: 0xff3040, unlock: { kind: 'tokens', n: 15 } },
  { id: 'violet', name: 'Violeta Abissal', color: 0xb050ff, unlock: { kind: 'tokens', n: 25 } },
  { id: 'jade', name: 'Jade', color: 0x40ffa0, unlock: { kind: 'gold', n: 1200 } },
  { id: 'white', name: 'Luz Branca', color: 0xffffff, unlock: { kind: 'campaign' } },
  { id: 'rainbow', name: 'Prisma (muda de cor)', color: -2, unlock: { kind: 'arenaBest', n: 15 } },
];

export const AURAS: Cosmetic[] = [
  { id: 'none', name: 'Nenhuma', color: 0, unlock: { kind: 'free' } },
  { id: 'embers', name: 'Brasas', color: 0xff8030, unlock: { kind: 'level', n: 12 } },
  { id: 'frost', name: 'Flocos de Gelo', color: 0xc0f0ff, unlock: { kind: 'boss', id: 'hrimvald' } },
  { id: 'petals', name: 'Pétalas', color: 0xff9ac8, unlock: { kind: 'tokens', n: 30 } },
  { id: 'aether', name: 'Centelhas de Éter', color: 0x60ffe8, unlock: { kind: 'tokens', n: 60 } },
  { id: 'shadow', name: 'Névoa Sombria', color: 0x6a20a0, unlock: { kind: 'boss', id: 'morwen' } },
  { id: 'divine', name: 'Halo Divino', color: 0xfff0a0, unlock: { kind: 'campaign' } },
];

export const DEFAULT_LOOK: Look = { outfit: 'ordem', hairStyle: 'spiky', hair: 0xa8b4d0, trail: 'weapon', aura: 'none' };

export function getLook(d: PlayerData): Look { return { ...DEFAULT_LOOK, ...(d.flags.look || {}) }; }

/** Build the HumanSpec used to render a look (shared by the player and online peers). */
export function lookSpec(look: Partial<Look>): HumanSpec {
  const o = OUTFITS.find((x) => x.id === look.outfit) ?? OUTFITS[0];
  const spec: HumanSpec = { ...BASE_SPEC, ...o.spec };
  spec.hairStyle = look.hairStyle ?? 'spiky';
  spec.hair = look.hair ?? BASE_SPEC.hair;
  return spec;
}

export function unlockText(u: Unlock): string {
  switch (u.kind) {
    case 'free': return 'Disponível';
    case 'level': return `Alcance o nível ${u.n}`;
    case 'boss': return 'Derrote um chefe específico';
    case 'tokens': return `${u.n} Fichas da Arena`;
    case 'gold': return `${u.n} ouro`;
    case 'campaign': return 'Conclua a campanha';
    case 'arenaBest': return `Alcance a onda ${u.n} na Arena`;
    case 'achievements': return `${u.n} conquistas`;
  }
}
/** Purchasable unlocks (tokens/gold) must be bought; the rest unlock automatically. */
export function isPurchase(u: Unlock) { return u.kind === 'tokens' || u.kind === 'gold'; }
export function isUnlocked(d: PlayerData, key: string, u: Unlock): boolean {
  const owned: string[] = d.flags.ownedCos || [];
  switch (u.kind) {
    case 'free': return true;
    case 'level': return d.level >= (u.n ?? 0);
    case 'boss': return (d.bossKills[u.id!] || 0) > 0;
    case 'tokens': case 'gold': return owned.includes(key);
    case 'campaign': return !!d.flags.campaignDone;
    case 'arenaBest': return ((d.flags.arenaBest as number) || 0) >= (u.n ?? 0);
    case 'achievements': return Object.keys(d.achievements || {}).length >= (u.n ?? 0);
  }
}
/** Try to buy a purchasable cosmetic; returns an error string or '' on success. */
export function buyCosmetic(d: PlayerData, key: string, u: Unlock): string {
  if (isUnlocked(d, key, u)) return '';
  if (u.kind === 'tokens') {
    const t = (d.flags.arenaTokens as number) || 0;
    if (t < (u.n ?? 0)) return `Faltam ${(u.n ?? 0) - t} Fichas da Arena.`;
    d.flags.arenaTokens = t - (u.n ?? 0);
  } else if (u.kind === 'gold') {
    if (d.gold < (u.n ?? 0)) return 'Ouro insuficiente.';
    d.gold -= u.n ?? 0;
  } else return 'Ainda bloqueado: ' + unlockText(u);
  d.flags.ownedCos = [...(d.flags.ownedCos || []), key];
  return '';
}
