import type { Game } from '../game/Game';
import { h, clear, fmtTime, hex } from './dom';
import { events } from '../core/Events';
import { settings, saveSettings, applyPreset, ACTION_LABELS, keyLabel, resetBindings, Quality } from '../core/Settings';
import { audio } from '../audio/Audio';
import { GearItem, WeaponItem, ArmorItem, STACKS, RARITY_NAMES, RARITY_COLORS, WEAPON_TYPE_NAMES, SLOT_NAMES, ELEMENT_NAMES, ELEMENT_COLORS, ELEMENT_DESC, PERKS, weaponAtk, armorDef, upgradeCost, ENCHANT_COST, Element, ArmorSlot } from '../data/items';
import { ATTR_NAMES, ATTR_DESC, Attr } from '../rpg/PlayerData';
import { SKILL_TREE, BRANCH_NAMES, ACTIVE_SKILLS, Branch } from '../data/skills';
import { ACHIEVEMENTS } from '../data/achievements';
import { questDef } from '../rpg/Quests';
import { WAYPOINTS, SETTLEMENTS, DUNGEON_ENTRANCES, WORLD_HALF, REGIONS } from '../data/world';
import { DUNGEONS } from '../dungeon/Dungeon';
import { MAX_UPGRADE, SHOP_STACKS } from '../rpg/Economy';
import { Save } from '../rpg/Save';
import { EMOTES } from '../net/RemotePlayer';
import { OUTFITS, HAIR_STYLES, HAIR_COLORS, TRAILS, AURAS, getLook, isUnlocked, isPurchase, unlockText, buyCosmetic, Unlock, Look } from '../data/skins';

export type Tab = 'inventory' | 'character' | 'look' | 'online' | 'skills' | 'journal' | 'map' | 'achievements' | 'settings' | 'system';
const TABS: [Tab, string][] = [['inventory', 'Inventário'], ['character', 'Personagem'], ['look', 'Visual'], ['online', 'Online'], ['skills', 'Habilidades'], ['journal', 'Diário'], ['map', 'Mapa'], ['achievements', 'Conquistas'], ['settings', 'Ajustes'], ['system', 'Sistema']];
type Station = 'shop' | 'smith' | 'alchemy' | 'enchant' | 'wardrobe';

export class Menus {
  root: HTMLDivElement;
  body!: HTMLDivElement;
  tabsEl!: HTMLDivElement;
  open = false;
  tab: Tab = 'inventory';
  station: Station | null = null; shopId = 'general';
  invFilter: 'weapon' | 'armor' | 'stack' = 'weapon';
  selGear: string | null = null; selStack: string | null = null;
  selSkill: string | null = null;
  mapImg: HTMLCanvasElement | null = null;
  onClose: (() => void) | null = null;
  constructor(public game: Game, parent: HTMLElement) {
    this.root = h('div', { class: 'menu hidden' });
    parent.append(this.root);
    events.on('gearGained', () => this.open && this.refresh());
    events.on('onlineState', () => this.open && !this.station && this.tab === 'online' && this.refresh());
    events.on('chat', () => { if (this.open && !this.station && this.tab === 'online') this.renderChatLog(); });
  }
  get d() { return this.game.data; }
  show(tab: Tab) {
    this.station = null;
    this.tab = tab; this.open = true;
    this.game.input.releasePointer();
    audio.play('uiOpen');
    this.render();
  }
  showStation(kind: Station, shop = 'general') {
    this.station = kind; this.shopId = shop; this.open = true;
    this.selGear = null; this.selStack = null;
    this.game.input.releasePointer();
    audio.play('uiOpen');
    this.render();
  }
  /** True while the wardrobe preview (live character view) is on screen. */
  previewing() { return this.open && (this.station === 'wardrobe' || (!this.station && this.tab === 'look')); }
  private camSaved: { yaw: number; pitch: number; dist: number } | null = null;
  private syncPreviewCam() {
    const cam = this.game.cam;
    if (this.previewing()) {
      if (!this.camSaved) this.camSaved = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.wantDist };
      cam.yaw = this.game.player.facing + 0.5; cam.pitch = 0.12; cam.wantDist = 3.4;
    } else if (this.camSaved) { cam.yaw = this.camSaved.yaw; cam.pitch = this.camSaved.pitch; cam.wantDist = this.camSaved.dist; this.camSaved = null; }
  }
  close() {
    if (!this.open) return;
    this.open = false; this.root.classList.add('hidden');
    this.syncPreviewCam();
    audio.play('ui', 0.5, 0.8);
    this.game.input.resetAll();
    this.game.input.wantPointerLock = true;
    saveSettings();
    const cb = this.onClose; this.onClose = null; cb?.();
  }
  refresh() { if (this.open) this.render(); }
  private render() {
    this.root.classList.remove('hidden');
    clear(this.root);
    this.root.classList.toggle('preview', this.previewing());
    this.syncPreviewCam();
    const head = h('div', { class: 'menu-head' });
    if (this.station) {
      const names: Record<Station, string> = { shop: 'Mercador', smith: 'Forja', alchemy: 'Alquimia', enchant: 'Encantamento', wardrobe: 'Guarda-roupa' };
      head.append(h('div', { class: 'menu-title' }, names[this.station]));
    } else {
      this.tabsEl = h('div', { class: 'tabs' });
      for (const [id, name] of TABS) this.tabsEl.append(h('button', { class: 'tab' + (id === this.tab ? ' on' : ''), onclick: () => { this.tab = id; audio.play('ui', 0.4); this.render(); } }, name));
      head.append(this.tabsEl);
    }
    head.append(h('div', { class: 'gold' }, `◎ ${this.d.gold.toLocaleString('pt-BR')}`), h('button', { class: 'close', onclick: () => this.close() }, '✕'));
    this.body = h('div', { class: 'menu-body' });
    this.root.append(h('div', { class: 'menu-panel' }, head, this.body));
    if (this.station === 'shop') this.renderShop();
    else if (this.station === 'smith') this.renderSmith();
    else if (this.station === 'alchemy') this.renderCraft('alchemy');
    else if (this.station === 'enchant') this.renderEnchant();
    else if (this.station === 'wardrobe') this.renderWardrobe();
    else switch (this.tab) {
      case 'inventory': this.renderInventory(); break;
      case 'character': this.renderCharacter(); break;
      case 'look': this.renderWardrobe(); break;
      case 'online': this.renderOnline(); break;
      case 'skills': this.renderSkills(); break;
      case 'journal': this.renderJournal(); break;
      case 'map': this.renderMap(); break;
      case 'achievements': this.renderAchievements(); break;
      case 'settings': this.renderSettings(); break;
      case 'system': this.renderSystem(); break;
    }
  }

  // ---------------------------------------------------------------- shared item widgets
  private gearLine(g: GearItem, extra?: string) {
    const eq = this.d.isEquipped(g.uid);
    const sub = g.kind === 'weapon' ? `${WEAPON_TYPE_NAMES[g.type]} · ATQ ${weaponAtk(g)}` : `${SLOT_NAMES[g.slot]} · DEF ${armorDef(g)}`;
    return h('div', { class: 'item' + (this.selGear === g.uid ? ' sel' : ''), style: { borderLeftColor: RARITY_COLORS[g.rarity] }, onclick: () => { this.selGear = g.uid; this.selStack = null; audio.play('ui', 0.3); this.render(); } },
      h('div', { class: 'in', style: { color: RARITY_COLORS[g.rarity] } }, `${g.name}${g.upgrade ? ' +' + g.upgrade : ''}`),
      h('div', { class: 'is' }, sub + (eq ? ' · EQUIPADO' : '') + (extra ? ' · ' + extra : '')));
  }
  private gearDetail(g: GearItem) {
    const box = h('div', { class: 'detail' });
    box.append(h('div', { class: 'dn', style: { color: RARITY_COLORS[g.rarity] } }, `${g.name}${g.upgrade ? ' +' + g.upgrade : ''}`), h('div', { class: 'dr' }, `${RARITY_NAMES[g.rarity]} · Nível de item ${g.ilvl}`));
    const cur = this.compareTarget(g);
    const row = (label: string, v: number | string, c?: number) => {
      const diff = typeof v === 'number' && c !== undefined ? v - c : 0;
      return h('div', { class: 'stat' }, h('span', {}, label), h('b', {}, String(v)), diff ? h('i', { class: diff > 0 ? 'up' : 'down' }, (diff > 0 ? '▲' : '▼') + Math.abs(Math.round(diff * 10) / 10)) : null);
    };
    if (g.kind === 'weapon') {
      const cw = cur as WeaponItem | null;
      box.append(h('div', { class: 'dr' }, WEAPON_TYPE_NAMES[g.type]));
      box.append(row('Ataque', weaponAtk(g), cw ? weaponAtk(cw) : undefined), row('Crítico', Math.round(g.crit * 1000) / 10 + '%'));
      if (g.enchant) box.append(h('div', { class: 'perk', style: { color: hex(ELEMENT_COLORS[g.enchant]) } }, `Encantamento: ${ELEMENT_NAMES[g.enchant]} — ${ELEMENT_DESC[g.enchant]}`));
      if (g.perk && PERKS[g.perk]) box.append(h('div', { class: 'perk' }, `✦ ${PERKS[g.perk].name}: ${PERKS[g.perk].desc}`));
      box.append(h('div', { class: 'hint' }, styleHint(g.type)));
    } else {
      const ca = cur as ArmorItem | null;
      box.append(row('Defesa', armorDef(g), ca ? armorDef(ca) : undefined), row('Vida', g.hp, ca ? ca.hp : undefined));
      for (const [k, v] of Object.entries(g.bonus)) box.append(row(ATTR_NAMES[k as Attr], '+' + v));
      box.append(h('div', { class: 'hint' }, `Conjunto: ${g.set}`));
    }
    return box;
  }
  private compareTarget(g: GearItem): GearItem | null {
    if (this.d.isEquipped(g.uid)) return null;
    const slot = g.kind === 'weapon' ? 'weapon' : g.slot;
    const uid = (this.d.equipped as any)[slot];
    return this.d.gear.find((x) => x.uid === uid) ?? null;
  }
  private stackLine(id: string, n: number, extra?: string, onclick?: () => void) {
    const s = STACKS[id];
    return h('div', { class: 'item' + (this.selStack === id ? ' sel' : ''), style: { borderLeftColor: RARITY_COLORS[s.rarity] }, onclick: onclick ?? (() => { this.selStack = id; this.selGear = null; audio.play('ui', 0.3); this.render(); }) },
      h('div', { class: 'in' }, h('span', { style: { color: s.color } }, s.icon + ' '), `${s.name} ×${n}`), h('div', { class: 'is' }, extra ?? s.desc));
  }

  // ---------------------------------------------------------------- inventory
  private renderInventory() {
    const d = this.d;
    const eqRow = h('div', { class: 'equip-row' });
    for (const slot of ['weapon', 'head', 'body', 'hands', 'feet', 'trinket'] as const) {
      const g = d.gear.find((x) => x.uid === (d.equipped as any)[slot]);
      eqRow.append(h('div', { class: 'eq', style: { borderColor: g ? RARITY_COLORS[g.rarity] : '#333' }, onclick: () => { if (g) { this.selGear = g.uid; this.invFilter = g.kind === 'weapon' ? 'weapon' : 'armor'; this.render(); } } },
        h('div', { class: 'el' }, slot === 'weapon' ? 'Arma' : SLOT_NAMES[slot as ArmorSlot]), h('div', { class: 'ev', style: { color: g ? RARITY_COLORS[g.rarity] : '#666' } }, g ? g.name + (g.upgrade ? ' +' + g.upgrade : '') : '— vazio —')));
    }
    const filters = h('div', { class: 'filters' });
    for (const [k, n] of [['weapon', 'Armas'], ['armor', 'Armaduras'], ['stack', 'Itens e Materiais']] as const) filters.append(h('button', { class: 'chip' + (this.invFilter === k ? ' on' : ''), onclick: () => { this.invFilter = k; this.render(); } }, n));
    const list = h('div', { class: 'list' });
    if (this.invFilter === 'stack') {
      const ids = Object.keys(d.stacks).filter((id) => STACKS[id] && d.stacks[id] > 0).sort((a, b) => STACKS[a].type.localeCompare(STACKS[b].type) || STACKS[b].rarity - STACKS[a].rarity);
      for (const id of ids) list.append(this.stackLine(id, d.stacks[id]));
      if (!ids.length) list.append(h('div', { class: 'empty' }, 'Nenhum item.'));
    } else {
      const gear = d.gear.filter((g) => g.kind === this.invFilter).sort((a, b) => Number(d.isEquipped(b.uid)) - Number(d.isEquipped(a.uid)) || b.rarity - a.rarity || b.ilvl - a.ilvl);
      for (const g of gear) list.append(this.gearLine(g));
      if (!gear.length) list.append(h('div', { class: 'empty' }, 'Nenhum equipamento.'));
    }
    const side = h('div', { class: 'side' });
    const g = d.gear.find((x) => x.uid === this.selGear);
    if (g) {
      side.append(this.gearDetail(g));
      const acts = h('div', { class: 'acts' });
      if (!d.isEquipped(g.uid)) acts.append(h('button', { class: 'btn primary', onclick: () => { d.equip(g.uid); audio.play('swing', 0.5); this.render(); } }, 'Equipar'));
      else if (g.kind === 'armor') acts.append(h('button', { class: 'btn', onclick: () => { d.unequip(g.slot); this.render(); } }, 'Desequipar'));
      if (!d.isEquipped(g.uid)) acts.append(h('button', { class: 'btn danger', onclick: () => { if (this.game.economy.salvage(g.uid)) { this.selGear = null; this.render(); } } }, 'Desmontar'));
      side.append(acts);
    } else if (this.selStack && d.stacks[this.selStack]) {
      const s = STACKS[this.selStack];
      side.append(h('div', { class: 'detail' }, h('div', { class: 'dn', style: { color: s.color } }, `${s.icon} ${s.name}`), h('div', { class: 'dr' }, `${RARITY_NAMES[s.rarity]} · ${s.type === 'consumable' ? 'Consumível' : s.type === 'key' ? 'Item-chave' : 'Material'}`), h('p', {}, s.desc), h('div', { class: 'hint' }, `Quantidade: ${d.stacks[this.selStack]}`)));
      if (s.type === 'consumable') side.append(h('div', { class: 'acts' }, h('button', { class: 'btn primary', onclick: () => { this.game.player.useConsumable(s.id); this.render(); } }, 'Usar')));
    } else side.append(h('div', { class: 'detail muted' }, 'Selecione um item para ver detalhes.'));
    this.body.append(h('div', { class: 'cols' }, h('div', { class: 'main' }, eqRow, filters, list), side));
  }

  // ---------------------------------------------------------------- character
  private renderCharacter() {
    const d = this.d, p = this.game.player;
    const attrs = h('div', { class: 'attrs' });
    attrs.append(h('div', { class: 'sec' }, `Pontos de atributo disponíveis: ${d.attrPoints}`));
    for (const a of Object.keys(ATTR_NAMES) as Attr[]) {
      const bonus = d.totalAttr(a) - d.attrs[a];
      attrs.append(h('div', { class: 'attr' },
        h('div', { class: 'an' }, ATTR_NAMES[a], h('small', {}, ATTR_DESC[a])),
        h('div', { class: 'av' }, String(d.attrs[a]), bonus ? h('i', {}, ` +${bonus}`) : null),
        h('button', { class: 'btn small', disabled: d.attrPoints < 1 ? 'disabled' : undefined, onclick: () => { if (d.attrPoints > 0) { d.attrs[a]++; d.attrPoints--; p.maxHp = d.maxHp(); audio.play('ui', 0.5, 1.4); this.render(); } } }, '+')));
    }
    const st = (n: string, v: string) => h('div', { class: 'stat' }, h('span', {}, n), h('b', {}, v));
    const w = d.weapon();
    const stats = h('div', { class: 'detail' },
      h('div', { class: 'dn' }, d.name), h('div', { class: 'dr' }, `Nível ${d.level} · ${d.ngPlus ? `Ascensão ${d.ngPlus} · ` : ''}Capítulo ${Math.min(d.chapter, 6)}`),
      st('Experiência', `${d.xp} / ${d.xpToNext()}`), st('Vida máxima', String(d.maxHp())), st('Vigor máximo', String(d.maxStamina())), st('Ataque', String(Math.round(d.attack()))),
      st('Defesa', String(d.defense())), st('Chance crítica', (Math.round(d.critChance() * 1000) / 10) + '%'), st('Dano de habilidade', '×' + d.skillMul().toFixed(2)),
      st('Arma', w ? `${w.name} (${WEAPON_TYPE_NAMES[w.type]})` : '—'),
      st('Corações de Éter', `${['heart_life', 'heart_frost', 'heart_flame', 'heart_shadow', 'heart_light'].filter((x) => d.hasStack(x)).length} / 5`),
      st('Fragmentos de Eco', `${d.shards.length}`), st('Baús abertos', `${d.chests.length}`), st('Inimigos derrotados', `${d.counters.kills || 0}`),
      st('Recorde no Labirinto', `Andar ${d.labBest}`), st('Tempo de jogo', fmtTime(d.playtime)));
    if (p.buffs.fury > 0 || p.buffs.iron > 0 || p.buffs.vigor > 0) stats.append(h('div', { class: 'hint' }, `Efeitos ativos: ${[p.buffs.fury > 0 ? 'Fúria' : '', p.buffs.iron > 0 ? 'Ferro' : '', p.buffs.vigor > 0 ? 'Vigor' : ''].filter(Boolean).join(', ')}`));
    this.body.append(h('div', { class: 'cols' }, h('div', { class: 'main' }, attrs), h('div', { class: 'side' }, stats)));
  }

  // ---------------------------------------------------------------- skills
  private renderSkills() {
    const d = this.d;
    const tree = h('div', { class: 'tree' });
    for (const br of ['blade', 'guard', 'aether'] as Branch[]) {
      const col = h('div', { class: 'branch ' + br }, h('div', { class: 'bn' }, BRANCH_NAMES[br]));
      for (const n of SKILL_TREE.filter((s) => s.branch === br).sort((a, b) => a.tier - b.tier)) {
        const r = d.rank(n.id);
        const can = d.canUnlock(n.id);
        col.append(h('div', { class: 'node' + (r > 0 ? ' owned' : '') + (can ? ' can' : '') + (this.selSkill === n.id ? ' sel' : '') + (n.active ? ' active' : ''), onclick: () => { this.selSkill = n.id; audio.play('ui', 0.3); this.render(); } },
          h('div', { class: 'nn' }, n.name), h('div', { class: 'nr' }, `${r}/${n.max}`)));
      }
      tree.append(col);
    }
    const side = h('div', { class: 'side' });
    side.append(h('div', { class: 'sec' }, `Pontos de habilidade: ${d.skillPoints}`));
    const n = SKILL_TREE.find((s) => s.id === this.selSkill);
    if (n) {
      const box = h('div', { class: 'detail' }, h('div', { class: 'dn' }, n.name), h('div', { class: 'dr' }, `${BRANCH_NAMES[n.branch]} · Rank ${d.rank(n.id)}/${n.max}`), h('p', {}, n.desc));
      if (n.req) box.append(h('div', { class: 'hint' }, `Requer: ${SKILL_TREE.find((s) => s.id === n.req)!.name}`));
      if (n.minLevel) box.append(h('div', { class: 'hint' }, `Nível mínimo: ${n.minLevel}`));
      box.append(h('button', { class: 'btn primary', disabled: d.canUnlock(n.id) ? undefined : 'disabled', onclick: () => { if (d.unlock(n.id)) { audio.play('levelup', 0.5, 1.5); this.render(); } } }, d.rank(n.id) >= n.max ? 'Máximo' : 'Aprender (1 ponto)'));
      side.append(box);
    }
    // equip slots
    const known = d.knownActives();
    const slotsBox = h('div', { class: 'detail' }, h('div', { class: 'dn' }, 'Habilidades equipadas'));
    const keys = ['skill1', 'skill2', 'skill3'];
    for (let i = 0; i < 3; i++) {
      const ult = i === 2;
      const opts = known.filter((k) => !!ACTIVE_SKILLS[k].ult === ult);
      const sel = h('select', { class: 'sel', onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (!ult) { const other = d.equippedSkills.indexOf(v); if (other >= 0 && other !== i && v) d.equippedSkills[other] = ''; } d.equippedSkills[i] = v; this.render(); } });
      sel.append(h('option', { value: '' }, '— vazio —'));
      for (const k of opts) { const o = h('option', { value: k }, `${ACTIVE_SKILLS[k].icon} ${ACTIVE_SKILLS[k].name}${ACTIVE_SKILLS[k].ult ? '' : ` (recarga ${ACTIVE_SKILLS[k].cd}s)`}`); if (d.equippedSkills[i] === k) o.setAttribute('selected', 'selected'); sel.append(o); }
      slotsBox.append(h('div', { class: 'stat' }, h('span', {}, `${ult ? 'Suprema' : 'Slot ' + (i + 1)} [${keyLabel(settings.bindings[keys[i]][0])}]`), sel));
    }
    slotsBox.append(h('div', { class: 'hint' }, 'A habilidade suprema consome 100 de energia, gerada ao acertar inimigos, aparar e esquivar perfeitamente.'));
    side.append(slotsBox);
    this.body.append(h('div', { class: 'cols' }, h('div', { class: 'main' }, tree), side));
  }

  // ---------------------------------------------------------------- journal
  private renderJournal() {
    const d = this.d, qm = this.game.quests;
    const main = h('div', { class: 'main' });
    const groups: [string, string][] = [['main', 'Campanha'], ['side', 'Missões secundárias'], ['daily', 'Missões diárias']];
    const tracked = qm.tracked();
    for (const [type, title] of groups) {
      main.append(h('div', { class: 'sec' }, title + (type === 'daily' ? ' · renovam à meia-noite' : '')));
      const act = qm.active().filter((a) => a.q.type === type);
      for (const a of act) {
        const cnt = a.s.count && a.s.count > 1 ? ` (${Math.min(a.st.progress, a.s.count)}/${a.s.count})` : '';
        main.append(h('div', { class: 'quest' + (tracked?.q.id === a.q.id ? ' tracked' : ''), onclick: () => { qm.setTracked(a.q.id); this.render(); } },
          h('div', { class: 'qn' }, a.q.name, tracked?.q.id === a.q.id ? h('span', { class: 'tag' }, 'RASTREADA') : null),
          h('div', { class: 'qd' }, a.q.desc), h('div', { class: 'qs' }, '▸ ' + a.s.text + cnt),
          h('div', { class: 'qr' }, `Recompensa: ${a.q.rewards.xp} XP · ${a.q.rewards.gold} ouro${(a.q.rewards.items ?? []).map(([id, n]) => ` · ${STACKS[id]?.name} ×${n}`).join('')}`)));
      }
      if (type === 'daily' && d.chapter < 1) main.append(h('div', { class: 'empty' }, 'Disponíveis após o Prólogo.'));
      else if (!act.length) main.append(h('div', { class: 'empty' }, type === 'daily' ? 'Todas as diárias de hoje foram concluídas. Volte amanhã!' : 'Nenhuma missão ativa.'));
    }
    const done = Object.values(d.quests).filter((s) => s.done && !s.id.startsWith('daily_'));
    const side = h('div', { class: 'side' }, h('div', { class: 'sec' }, `Concluídas (${done.length})`));
    for (const s of done) { const q = questDef(s.id, d.level); if (q) side.append(h('div', { class: 'qdone' }, '✔ ' + q.name)); }
    this.body.append(h('div', { class: 'cols' }, main, side));
  }

  // ---------------------------------------------------------------- map
  private renderMap() {
    const g = this.game, d = this.d;
    if (!this.mapImg) this.mapImg = g.terrain.renderMapCanvas(1024);
    const size = Math.min(window.innerHeight - 160, window.innerWidth - 80, 900);
    const cv = h('canvas', { class: 'worldmap', width: size, height: size });
    const ctx = cv.getContext('2d')!;
    const toM = (x: number, z: number): [number, number] => [((x + WORLD_HALF) / (WORLD_HALF * 2)) * size, ((z + WORLD_HALF) / (WORLD_HALF * 2)) * size];
    const draw = (hover: string | null) => {
      ctx.drawImage(this.mapImg!, 0, 0, size, size);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 0, size, size);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const r of REGIONS) { const [x, y] = toM(r.cx, r.cz); ctx.font = 'italic 600 15px Georgia, serif'; ctx.fillStyle = 'rgba(255,248,230,0.55)'; ctx.fillText(r.name, x, y - 30); }
      for (const s of SETTLEMENTS) { const [x, y] = toM(s.x, s.z); this.mIcon(ctx, x, y, '⌂', '#fff4d0', 16); ctx.font = '11px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(s.name, x, y + 14); }
      for (const de of DUNGEON_ENTRANCES) { const [x, y] = toM(de.x, de.z); const cleared = d.dungeonsCleared[de.id]; this.mIcon(ctx, x, y, '☗', cleared ? '#9adf9a' : '#ff9a7a', 16); ctx.font = '10px sans-serif'; ctx.fillStyle = '#ffd8c8'; ctx.fillText(DUNGEONS[de.id].name, x, y + 13); }
      for (const w of WAYPOINTS) { const [x, y] = toM(w.x, w.z); const on = d.waypoints.includes(w.id); this.mIcon(ctx, x, y, '◈', hover === w.id ? '#ffffff' : on ? '#60e8ff' : '#7a8a9a', hover === w.id ? 22 : 17); }
      const qt = g.questTarget(); if (qt) { const [x, y] = toM(qt.x, qt.z); this.mIcon(ctx, x, y, '◆', '#ffd040', 18); }
      if (g.eventMarker) { const [x, y] = toM(g.eventMarker.x, g.eventMarker.z); this.mIcon(ctx, x, y, '✸', '#ff80c0', 18); }
      const pp = g.dungeon ? g.returnPos : g.player.pos; const [px, py] = toM(pp.x, pp.z);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-g.player.facing + Math.PI); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    };
    const pick = (ev: MouseEvent) => {
      const r = cv.getBoundingClientRect(); const mx = (ev.clientX - r.left) * (size / r.width), my = (ev.clientY - r.top) * (size / r.height);
      for (const w of WAYPOINTS) { const [x, y] = toM(w.x, w.z); if (Math.hypot(mx - x, my - y) < 14) return w.id; }
      return null;
    };
    const info = h('div', { class: 'mapinfo' }, g.dungeon ? 'Teletransporte indisponível dentro de masmorras.' : 'Clique em um santuário ativado (◈ azul) para se teletransportar.');
    cv.addEventListener('mousemove', (e) => { const id = pick(e); draw(id); cv.style.cursor = id && d.waypoints.includes(id) ? 'pointer' : 'default'; if (id) { const w = WAYPOINTS.find((x) => x.id === id)!; info.textContent = `${w.name} — ${d.waypoints.includes(id) ? 'clique para viajar' : 'ainda não ativado'}`; } });
    cv.addEventListener('click', (e) => { const id = pick(e); if (id && d.waypoints.includes(id) && g.teleport(id)) this.close(); else if (id) audio.play('error'); });
    draw(null);
    const legend = h('div', { class: 'legend' }, h('span', {}, '⌂ Vilarejo'), h('span', {}, '◈ Santuário'), h('span', {}, '☗ Masmorra'), h('span', { style: { color: '#ffd040' } }, '◆ Objetivo'), h('span', { style: { color: '#ff80c0' } }, '✸ Evento'));
    this.body.append(h('div', { class: 'mapwrap' }, cv, h('div', {}, info, legend, h('div', { class: 'hint' }, `Santuários ativados: ${d.waypoints.length}/${WAYPOINTS.length}`))));
  }
  private mIcon(ctx: CanvasRenderingContext2D, x: number, y: number, t: string, c: string, s: number) { ctx.font = `bold ${s}px sans-serif`; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 4; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); }

  // ---------------------------------------------------------------- achievements
  private renderAchievements() {
    const d = this.d;
    const n = Object.keys(d.achievements).length;
    const grid = h('div', { class: 'achgrid' });
    for (const a of ACHIEVEMENTS) {
      const got = !!d.achievements[a.id];
      grid.append(h('div', { class: 'ach' + (got ? ' got' : '') }, h('div', { class: 'ai' }, a.icon), h('div', {}, h('div', { class: 'an' }, a.name), h('div', { class: 'ad' }, a.desc), h('div', { class: 'ag' }, got ? `Desbloqueada em ${new Date(d.achievements[a.id]).toLocaleDateString('pt-BR')}` : `Recompensa: ${a.gold} ouro`))));
    }
    this.body.append(h('div', { class: 'sec' }, `Conquistas: ${n}/${ACHIEVEMENTS.length}`), grid);
  }

  // ---------------------------------------------------------------- settings
  private renderSettings() {
    const g = this.game;
    const apply = () => { saveSettings(); g.engine.applySettings(); g.sky.applyShadowSettings(); audio.applyVolumes(); g.world.update(0, g.player.pos, false); };
    const sec = (t: string) => h('div', { class: 'sec' }, t);
    const toggle = (label: string, key: keyof typeof settings) => h('label', { class: 'opt' }, h('span', {}, label), h('input', { type: 'checkbox', checked: settings[key] ? 'checked' : undefined, onchange: (e: Event) => { (settings as any)[key] = (e.target as HTMLInputElement).checked; apply(); } }));
    const slider = (label: string, key: keyof typeof settings, min: number, max: number, step: number, fmt = (v: number) => v.toFixed(2)) => {
      const val = h('b', {}, fmt(settings[key] as number));
      return h('label', { class: 'opt' }, h('span', {}, label), h('input', { type: 'range', min, max, step, value: settings[key], oninput: (e: Event) => { const v = parseFloat((e.target as HTMLInputElement).value); (settings as any)[key] = v; val.textContent = fmt(v); }, onchange: () => apply() }), val);
    };
    const presets = h('div', { class: 'filters' });
    for (const [q, n] of [['low', 'Baixa'], ['medium', 'Média'], ['high', 'Alta'], ['ultra', 'Ultra']] as [Quality, string][]) presets.append(h('button', { class: 'chip' + (settings.quality === q ? ' on' : ''), onclick: () => { applyPreset(q); apply(); this.render(); } }, n));
    const gfx = h('div', { class: 'main' }, sec('Gráficos'), h('div', { class: 'opt' }, h('span', {}, 'Qualidade predefinida'), presets),
      toggle('Sombras', 'shadows'), slider('Resolução das sombras', 'shadowRes', 1024, 4096, 1024, (v) => String(v)), toggle('Brilho (bloom)', 'bloom'), toggle('Pós-processamento (cor, vinheta, distorções)', 'postFx'),
      slider('Escala de renderização', 'renderScale', 0.5, 1.5, 0.05), slider('Distância de visão (blocos)', 'viewDistance', 2, 8, 1, (v) => String(v)), slider('Densidade da grama', 'grassDensity', 0, 1, 0.05),
      toggle('Mostrar FPS', 'showFps'),
      sec('Áudio'), slider('Volume geral', 'masterVol', 0, 1, 0.05), slider('Música', 'musicVol', 0, 1, 0.05), slider('Efeitos', 'sfxVol', 0, 1, 0.05),
      sec('Câmera e toque'), slider('Sensibilidade', 'sensitivity', 0.2, 3, 0.05), toggle('Inverter eixo Y', 'invertY'), slider('Tremor de câmera', 'cameraShake', 0, 1.5, 0.05),
      slider('Tamanho dos botões de toque', 'touchButtonScale', 0.6, 1.5, 0.05), toggle('Forçar controles de toque', 'forceTouch'));
    const ctr = h('div', { class: 'side' }, sec('Controles (clique para remapear)'));
    for (const [act, label] of Object.entries(ACTION_LABELS)) {
      const btn = h('button', { class: 'bind' }, settings.bindings[act].map(keyLabel).join(' / '));
      btn.addEventListener('click', () => {
        btn.textContent = 'Pressione uma tecla...'; btn.classList.add('wait');
        g.input.captureNext = (code: string) => {
          if (code !== 'Escape') { for (const k of Object.keys(settings.bindings)) settings.bindings[k] = settings.bindings[k].filter((c) => c !== code || k === act); settings.bindings[act] = [code, ...settings.bindings[act].filter((c) => c !== code)].slice(0, 2); saveSettings(); }
          this.render();
        };
      });
      ctr.append(h('div', { class: 'stat' }, h('span', {}, label), btn));
    }
    ctr.append(h('button', { class: 'btn', onclick: () => { resetBindings(); this.render(); } }, 'Restaurar controles padrão'));
    this.body.append(h('div', { class: 'cols' }, gfx, ctr));
  }

  // ---------------------------------------------------------------- system
  private renderSystem() {
    const g = this.game, d = this.d;
    const ta = h('textarea', { class: 'savebox', placeholder: 'Cole aqui um código de save exportado para importar.' }) as HTMLTextAreaElement;
    const msg = h('div', { class: 'hint' });
    this.body.append(h('div', { class: 'cols' },
      h('div', { class: 'main' },
        h('div', { class: 'sec' }, 'Progresso'),
        h('p', {}, `${d.name} · Nível ${d.level} · Tempo de jogo ${fmtTime(d.playtime)}. O jogo salva automaticamente a cada minuto, ao ativar santuários, concluir missões e entrar ou sair de masmorras.`),
        h('div', { class: 'acts' },
          h('button', { class: 'btn primary', onclick: () => { msg.textContent = g.saveGame() ? 'Jogo salvo com sucesso.' : 'Falha ao salvar (armazenamento indisponível).'; } }, 'Salvar agora'),
          h('button', { class: 'btn', onclick: () => { g.saveGame(); ta.value = Save.exportString(d); ta.select(); msg.textContent = 'Copie o código acima.'; try { navigator.clipboard?.writeText(ta.value).then(() => (msg.textContent = 'Código copiado para a área de transferência.'), () => {}); } catch { /* clipboard blocked */ } } }, 'Exportar save'),
          h('button', { class: 'btn', onclick: () => { const nd = Save.importString(ta.value); if (!nd) { msg.textContent = 'Código inválido.'; audio.play('error'); return; } Save.write(nd); this.close(); g.startGame(nd); } }, 'Importar save'),
        ),
        ta, msg,
        h('div', { class: 'sec' }, 'Sessão'),
        h('div', { class: 'acts' },
          h('button', { class: 'btn', onclick: () => { g.saveGame(); location.reload(); } }, 'Salvar e voltar ao título'),
        ),
      ),
      h('div', { class: 'side' }, h('div', { class: 'sec' }, 'Como jogar'), h('div', { class: 'help', html: HELP }))));
  }

  // ---------------------------------------------------------------- stations
  private chatLogEl: HTMLDivElement | null = null;
  private renderChatLog() {
    const el = this.chatLogEl; if (!el) return;
    clear(el);
    for (const c of this.game.online.chat.slice(-40)) el.append(h('div', { class: 'cline' }, c.name ? h('b', { style: { color: c.color } }, c.name + ': ') : null, h('span', { style: c.name ? {} : { color: c.color } }, c.text)));
    el.scrollTop = el.scrollHeight;
  }
  private renderOnline() {
    const on = this.game.online; const d = this.d;
    const wrap = h('div', { class: 'online' });
    const left = h('div', { class: 'main' });
    if (on.status === 'off' || on.status === 'error') {
      left.append(h('div', { class: 'sec' }, 'Jogar com amigos'),
        h('p', { class: 'hint' }, `Você entra como "${d.name}". Crie uma sala e passe o código para seus amigos, ou digite o código de uma sala para entrar. Até ${6} jogadores por sala.`));
      left.append(h('button', { class: 'btn primary big', onclick: () => on.host() }, 'Criar sala', h('small', {}, 'Você será o anfitrião')));
      const inp = h('input', { class: 'name code', maxlength: '8', placeholder: 'CÓDIGO', autocapitalize: 'characters', spellcheck: 'false' }) as HTMLInputElement;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') on.join(inp.value); });
      left.append(h('div', { class: 'joinrow' }, inp, h('button', { class: 'btn primary', onclick: () => on.join(inp.value) }, 'Entrar na sala')));
      if (on.error) left.append(h('div', { class: 'err' }, on.error));
      left.append(h('div', { class: 'sec' }, 'Como funciona'), h('ul', { class: 'hint' },
        h('li', {}, 'Vocês se veem no mundo, com seus trajes, armas e golpes.'),
        h('li', {}, 'Seus golpes e habilidades também acertam os inimigos perto de você na tela dos amigos.'),
        h('li', {}, 'Use "Ir até" para viajar até um amigo no mundo aberto.'),
        h('li', {}, 'Entrem na mesma masmorra ou na Arena dos Ecos para lutar lado a lado.'),
        h('li', {}, 'Chat: tecla Enter no PC, ou o campo de mensagem aqui.')));
    } else if (on.status === 'connecting') {
      left.append(h('div', { class: 'sec' }, 'Conectando...'), h('p', { class: 'hint' }, on.isHost ? 'Criando a sala no servidor online.' : `Procurando a sala ${on.code}.`), h('button', { class: 'btn', onclick: () => on.leave(true) }, 'Cancelar'));
    } else {
      left.append(h('div', { class: 'sec' }, on.isHost ? 'Sua sala' : 'Sala'),
        h('div', { class: 'roomcode' }, on.code),
        h('div', { class: 'joinrow' },
          h('button', { class: 'btn', onclick: (e: Event) => { const b = e.currentTarget as HTMLButtonElement; try { navigator.clipboard?.writeText(on.code).then(() => (b.textContent = 'Copiado!'), () => (b.textContent = 'Copie: ' + on.code)); } catch { b.textContent = 'Copie: ' + on.code; } } }, 'Copiar código'),
          h('button', { class: 'btn danger', onclick: () => on.leave() }, 'Sair da sala')));
      left.append(h('div', { class: 'sec' }, `Jogadores (${on.playerCount})`));
      left.append(h('div', { class: 'pl me' }, h('b', {}, d.name), h('span', {}, `Nv. ${d.level} · você`)));
      for (const r of on.remotes.values()) {
        const where = r.ctx === 'world' ? 'Mundo aberto' : r.ctx.startsWith('d:arena') ? 'Arena dos Ecos' : 'Em uma masmorra';
        left.append(h('div', { class: 'pl' }, h('b', {}, r.name), h('span', {}, `Nv. ${r.level} · ${where} · ${Math.round(r.hp * 100)}% vida`), h('button', { class: 'btn small', onclick: () => { on.goTo(r.id); this.close(); } }, 'Ir até')));
      }
      if (!on.remotes.size) left.append(h('p', { class: 'hint' }, 'Esperando amigos... Passe o código da sala para eles.'));
      left.append(h('div', { class: 'sec' }, 'Emotes'));
      const er = h('div', { class: 'wrow' });
      for (const [id, sym] of EMOTES) er.append(h('button', { class: 'btn small emo', onclick: () => { on.sendEmote(id); this.close(); } }, sym));
      left.append(er);
    }
    const right = h('div', { class: 'side chatbox' }, h('div', { class: 'sec' }, 'Chat'));
    this.chatLogEl = h('div', { class: 'chatlog' });
    right.append(this.chatLogEl);
    if (on.online) {
      const ci = h('input', { class: 'chatin', maxlength: '140', placeholder: 'Mensagem...' }) as HTMLInputElement;
      const send = () => { on.sendChat(ci.value); ci.value = ''; ci.focus(); };
      ci.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); e.stopPropagation(); });
      right.append(h('div', { class: 'joinrow' }, ci, h('button', { class: 'btn primary', onclick: send }, 'Enviar')));
    }
    wrap.append(h('div', { class: 'cols' }, left, right));
    this.body.append(wrap);
    this.renderChatLog();
  }
  private renderWardrobe() {
    const d = this.d; const look = getLook(d);
    const set = (patch: Partial<Look>) => { d.flags.look = { ...look, ...patch }; events.emit('lookChanged'); audio.play('pickup', 0.6); this.render(); };
    const tokens = (d.flags.arenaTokens as number) || 0;
    const wrap = h('div', { class: 'wardrobe' });
    wrap.append(h('div', { class: 'wtop' }, h('span', {}, `Fichas da Arena: ${tokens}`), h('span', {}, `Recorde na Arena: onda ${d.flags.arenaBest ?? 0}`)));
    const card = (key: string, name: string, desc: string, u: Unlock, active: boolean, onEquip: () => void, swatch?: number) => {
      const ok = isUnlocked(d, key, u);
      const el = h('div', { class: 'wcard' + (active ? ' on' : '') + (ok ? '' : ' locked') });
      if (swatch !== undefined) el.append(h('div', { class: 'wsw', style: { background: swatch === -1 ? 'linear-gradient(90deg,#9fe8ff,#ffd070)' : swatch === -2 ? 'linear-gradient(90deg,#f44,#fd4,#4f8,#4af,#a4f)' : hex(swatch) } }));
      el.append(h('div', { class: 'wname' }, name));
      if (desc) el.append(h('div', { class: 'wdesc' }, desc));
      if (active) el.append(h('div', { class: 'wstate' }, 'Em uso'));
      else if (ok) el.append(h('button', { class: 'btn small', onclick: onEquip }, 'Usar'));
      else if (isPurchase(u)) el.append(h('button', { class: 'btn small primary', onclick: () => { const err = buyCosmetic(d, key, u); if (err) { events.emit('toast', err, 'error'); audio.play('error'); return; } audio.play('coin'); events.emit('toast', `${name} desbloqueado!`, 'main'); onEquip(); } }, `Comprar · ${unlockText(u)}`));
      else el.append(h('div', { class: 'wstate lock' }, '🔒 ' + unlockText(u)));
      return el;
    };
    const sec = (title: string) => { const g = h('div', { class: 'wgrid' }); wrap.append(h('div', { class: 'sec' }, title), g); return g; };
    const g1 = sec('Trajes');
    for (const o of OUTFITS) g1.append(card('o_' + o.id, o.name, o.desc, o.unlock, look.outfit === o.id, () => set({ outfit: o.id }), o.spec.coat ?? 0x24345e));
    wrap.append(h('div', { class: 'sec' }, 'Cabelo'));
    const hr = h('div', { class: 'wrow' });
    for (const [id, name] of HAIR_STYLES) hr.append(h('button', { class: 'btn small' + (look.hairStyle === id ? ' primary' : ''), onclick: () => set({ hairStyle: id }) }, name));
    wrap.append(hr);
    const hc = h('div', { class: 'wrow' });
    for (const c of HAIR_COLORS) hc.append(h('button', { class: 'wcol' + (look.hair === c ? ' on' : ''), 'aria-label': 'Cor de cabelo', style: { background: hex(c) }, onclick: () => set({ hair: c }) }));
    wrap.append(hc);
    const g2 = sec('Rastro da lâmina');
    for (const t of TRAILS) g2.append(card('t_' + t.id, t.name, '', t.unlock, look.trail === t.id, () => set({ trail: t.id }), t.color));
    const g3 = sec('Aura');
    for (const a of AURAS) g3.append(card('a_' + a.id, a.name, '', a.unlock, look.aura === a.id, () => set({ aura: a.id }), a.id === 'none' ? 0x333340 : a.color));
    wrap.append(h('div', { class: 'hint' }, 'Fichas da Arena são ganhas vencendo ondas na Arena dos Ecos (fale com Kaia em Elderbrook). Trajes de chefe desbloqueiam automaticamente.'));
    this.body.append(wrap);
  }
  private renderShop() {
    const d = this.d, eco = this.game.economy;
    const region = Math.max(0, this.game.region);
    const buy = h('div', { class: 'main' }, h('div', { class: 'sec' }, 'Comprar'));
    for (const id of SHOP_STACKS[this.shopId] ?? SHOP_STACKS.general) buy.append(this.stackLine(id, 1, `${STACKS[id].desc} — ${eco.stackPrice(id)} ouro`, () => { if (eco.buyStack(id)) this.render(); }));
    buy.append(h('div', { class: 'sec' }, 'Equipamentos (renova diariamente)'));
    for (const g of eco.shopGear(this.shopId, region)) {
      const line = this.gearLine(g, `${eco.gearPrice(g)} ouro`);
      line.onclick = () => { this.selGear = g.uid; this.render(); };
      buy.append(line);
    }
    const side = h('div', { class: 'side' });
    const sg = eco.shopGear(this.shopId, region).find((x) => x.uid === this.selGear);
    const own = d.gear.find((x) => x.uid === this.selGear);
    if (sg) { side.append(this.gearDetail(sg), h('button', { class: 'btn primary', onclick: () => { if (eco.buyGear(this.shopId, region, sg.uid)) { this.selGear = null; this.render(); } } }, `Comprar por ${eco.gearPrice(sg)} ouro`)); }
    else if (own) { side.append(this.gearDetail(own), h('button', { class: 'btn', disabled: d.isEquipped(own.uid) ? 'disabled' : undefined, onclick: () => { if (eco.sellGear(own.uid)) { this.selGear = null; this.render(); } } }, `Vender por ${eco.sellPrice(own)} ouro`)); }
    side.append(h('div', { class: 'sec' }, 'Vender'));
    for (const g of d.gear.filter((x) => !d.isEquipped(x.uid)).sort((a, b) => a.rarity - b.rarity)) side.append(this.gearLine(g, `${eco.sellPrice(g)} ouro`));
    for (const id of Object.keys(d.stacks).filter((k) => STACKS[k] && STACKS[k].type === 'material' && d.stacks[k] > 0)) side.append(this.stackLine(id, d.stacks[id], `Vender 1 por ${eco.stackSell(id)} ouro`, () => { if (eco.sellStack(id)) this.render(); }));
    this.body.append(h('div', { class: 'cols' }, buy, side));
  }
  private renderSmith() {
    const d = this.d, eco = this.game.economy;
    const main = h('div', { class: 'main' }, h('div', { class: 'sec' }, 'Aprimorar equipamento'));
    for (const g of [...d.gear].sort((a, b) => Number(d.isEquipped(b.uid)) - Number(d.isEquipped(a.uid)) || b.rarity - a.rarity)) main.append(this.gearLine(g, g.upgrade >= MAX_UPGRADE ? 'MÁX' : `+${g.upgrade}`));
    const side = h('div', { class: 'side' });
    const g = d.gear.find((x) => x.uid === this.selGear);
    if (g) {
      side.append(this.gearDetail(g));
      if (g.upgrade < MAX_UPGRADE) {
        const c = upgradeCost(g);
        side.append(h('div', { class: 'cost' }, `Custo: ${c.gold} ouro · ${c.qty}× ${STACKS[c.mat].name} (você tem ${d.stacks[c.mat] || 0})`),
          h('button', { class: 'btn primary', disabled: eco.canUpgrade(g) ? undefined : 'disabled', onclick: () => { if (eco.upgrade(g.uid)) this.render(); } }, `Aprimorar para +${g.upgrade + 1}`));
      } else side.append(h('div', { class: 'hint' }, 'Este item atingiu o aprimoramento máximo.'));
    }
    side.append(h('div', { class: 'sec' }, 'Fabricação'));
    this.craftList(side, 'smith');
    this.body.append(h('div', { class: 'cols' }, main, side));
  }
  private craftList(parent: HTMLElement, station: 'smith' | 'alchemy') {
    const d = this.d, eco = this.game.economy;
    for (const r of eco.recipes(station)) {
      const can = eco.canCraft(r);
      const needs = Object.entries(r.needs).map(([id, n]) => `${STACKS[id].name} ${d.stacks[id] || 0}/${n}`).join(' · ');
      parent.append(h('div', { class: 'recipe' + (can ? ' can' : '') },
        h('div', { class: 'in' }, r.name), h('div', { class: 'is' }, `${needs} · ${r.gold} ouro`),
        h('button', { class: 'btn small', disabled: can ? undefined : 'disabled', onclick: () => { if (eco.craft(r)) { events.emit('toast', `Fabricado: ${r.name}`); this.render(); } } }, 'Fabricar')));
    }
  }
  private renderCraft(station: 'alchemy') {
    const d = this.d;
    const main = h('div', { class: 'main' }, h('div', { class: 'sec' }, 'Receitas'));
    this.craftList(main, station);
    const side = h('div', { class: 'side' }, h('div', { class: 'sec' }, 'Ingredientes'));
    for (const id of Object.keys(d.stacks).filter((k) => STACKS[k] && (k.startsWith('herb') || k === 'hide' || k === 'ore_iron'))) side.append(this.stackLine(id, d.stacks[id]));
    side.append(h('div', { class: 'hint' }, 'Ervas podem ser colhidas pelo mundo e renascem todos os dias.'));
    this.body.append(h('div', { class: 'cols' }, main, side));
  }
  private renderEnchant() {
    const d = this.d, eco = this.game.economy;
    const main = h('div', { class: 'main' }, h('div', { class: 'sec' }, 'Escolha uma arma'));
    for (const g of d.gear.filter((x) => x.kind === 'weapon')) main.append(this.gearLine(g, g.enchant ? ELEMENT_NAMES[g.enchant] : 'sem encantamento'));
    const side = h('div', { class: 'side' });
    const g = d.gear.find((x) => x.uid === this.selGear && x.kind === 'weapon') as WeaponItem | undefined;
    if (g) {
      side.append(this.gearDetail(g));
      for (const el of Object.keys(ENCHANT_COST) as Element[]) {
        const c = ENCHANT_COST[el];
        side.append(h('div', { class: 'recipe' + (d.hasStack(c.mat, c.qty) && d.gold >= c.gold ? ' can' : '') },
          h('div', { class: 'in', style: { color: hex(ELEMENT_COLORS[el]) } }, ELEMENT_NAMES[el]), h('div', { class: 'is' }, `${ELEMENT_DESC[el]} — ${c.qty}× ${STACKS[c.mat].name} (${d.stacks[c.mat] || 0}) · ${c.gold} ouro`),
          h('button', { class: 'btn small', disabled: g.enchant === el ? 'disabled' : undefined, onclick: () => { if (eco.enchant(g.uid, el)) this.render(); } }, g.enchant === el ? 'Ativo' : 'Encantar')));
      }
    } else side.append(h('div', { class: 'detail muted' }, 'Selecione uma arma. Um novo encantamento substitui o anterior.'));
    this.body.append(h('div', { class: 'cols' }, main, side));
  }
}

function styleHint(t: WeaponItem['type']) {
  return {
    katana: 'Katana: combo de 5 golpes rápidos, alto crítico, contra-ataques velozes.',
    dual: 'Espadas Duplas: combo de 6 golpes, muito rápido, ótimo para gerar energia.',
    long: 'Espada Longa: equilibrada, golpes amplos e bom dano de postura.',
    great: 'Espadão: lento e devastador, quebra posturas e resiste a interrupções.',
  }[t];
}
const HELP = `
<p><b>Combate.</b> Ataque leve encadeia combos; segure o ataque pesado para carregar até 3 níveis. Ataque no ar para combos aéreos; ataque pesado no ar desfere um golpe descendente.</p>
<p><b>Defesa.</b> Bloquear no instante do golpe <b>apara</b> (parry) e abre um contra-ataque. Esquivar no último instante ativa a <b>esquiva perfeita</b>: o tempo desacelera.</p>
<p><b>Estilo (D → SSS).</b> Golpes variados, parries e esquivas perfeitas sobem seu estilo; tomar dano derruba. Estilo alto aumenta o dano, o XP e o ouro.</p>
<p><b>Execução.</b> Quebre a postura de um inimigo e use o <b>golpe pesado</b> perto dele para um golpe finalizador devastador.</p>
<p><b>Ataque da esquiva.</b> Ataque leve durante a esquiva dispara uma investida rápida.</p>
<p><b>Arena dos Ecos.</b> Fale com Kaia em Elderbrook: ondas infinitas, chefes a cada 10 ondas e Fichas para comprar trajes, rastros e auras (aba Visual ou Lio, o alfaiate).</p>
<p><b>Online.</b> Na aba Online, crie uma sala e passe o código para seus amigos. Enter abre o chat no PC.</p>
<p><b>Postura.</b> Golpes pesados, parries e ataques carregados enchem a barra amarela dos inimigos. Ao quebrar, eles ficam vulneráveis a um golpe crítico.</p>
<p><b>Exploração.</b> Corra (segure esquiva), escale paredes íngremes pulando contra elas, nade, invoque a montaria (Z). Ative santuários para viajar rápido pelo mapa.</p>
<p><b>Progressão.</b> Distribua atributos, aprenda habilidades, aprimore e encante armas nos ferreiros e encantadores. Missões diárias e o Labirinto Abissal renovam todos os dias.</p>`;
export { hex };
