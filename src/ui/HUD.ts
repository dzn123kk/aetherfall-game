import { RANKS } from '../combat/StyleMeter';
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { h, hex, clear } from './dom';
import { events } from '../core/Events';
import { settings, keyLabel } from '../core/Settings';
import { ACTIVE_SKILLS } from '../data/skills';
import { STACKS, RARITY_COLORS } from '../data/items';
import { WAYPOINTS, SETTLEMENTS, DUNGEON_ENTRANCES, WORLD_HALF } from '../data/world';
import { WEATHER_NAMES } from '../world/Weather';
import type { Boss } from '../entities/Boss';
import type { Enemy } from '../entities/Enemy';
import type { LootResult } from '../rpg/Loot';

const _p = new THREE.Vector3();
interface DmgNum { el: HTMLDivElement; pos: THREE.Vector3; t: number; vx: number }
interface EnemyBar { el: HTMLDivElement; fill: HTMLDivElement; post: HTMLDivElement; name: HTMLDivElement; used: boolean }

export class HUD {
  root: HTMLDivElement;
  hpFill!: HTMLDivElement; hpLag!: HTMLDivElement; hpText!: HTMLDivElement;
  stFill!: HTMLDivElement; xpFill!: HTMLDivElement; enFill!: HTMLDivElement; lvl!: HTMLDivElement; shieldFill!: HTMLDivElement;
  skills: { el: HTMLDivElement; icon: HTMLDivElement; cd: HTMLDivElement; key: HTMLDivElement }[] = [];
  potion!: HTMLDivElement;
  mini!: HTMLCanvasElement; miniCtx!: CanvasRenderingContext2D; mapImg: HTMLCanvasElement | null = null;
  miniInfo!: HTMLDivElement;
  tracker!: HTMLDivElement;
  bossBar!: HTMLDivElement; bossFill!: HTMLDivElement; bossPost!: HTMLDivElement; bossName!: HTMLDivElement; bossLag!: HTMLDivElement;
  boss: Boss | null = null;
  prompt!: HTMLDivElement;
  toasts!: HTMLDivElement;
  banner!: HTMLDivElement;
  lootFeed!: HTMLDivElement;
  reticle!: HTMLDivElement;
  dmg: DmgNum[] = [];
  bars: EnemyBar[] = [];
  fps!: HTMLDivElement; fpsAcc = 0; fpsN = 0;
  hpLagV = 1; bossLagV = 1;
  bannerT = 0;
  saveIcon!: HTMLDivElement;
  qDirty = true;
  constructor(public game: Game, parent: HTMLElement) {
    this.root = h('div', { class: 'hud hidden' });
    parent.append(this.root);
    this.build();
    events.on('dmgNumber', (pos: THREE.Vector3, v: number, type: string) => this.addDmg(pos, v, type));
    events.on('toast', (t: string, kind = '') => this.toast(t, kind));
    events.on('banner', (a: string, b: string, kind = '') => this.showBanner(a, b, kind));
    events.on('bossStart', (b: Boss) => { this.boss = b; this.bossLagV = 1; this.bossName.textContent = `${b.def.name} — ${b.def.title}`; this.bossBar.classList.remove('hidden'); });
    events.on('bossEnd', () => { this.boss = null; this.bossBar.classList.add('hidden'); });
    events.on('bossPhase', (b: Boss) => { this.toast(`${b.def.name} entra em uma nova fase!`, 'boss'); });
    events.on('loot', (l: LootResult, quiet: boolean) => this.loot(l, quiet));
    events.on('pickup', (id: string, n: number) => this.lootLine(`${STACKS[id].icon} ${STACKS[id].name} ×${n}`, STACKS[id].color));
    events.on('questUpdate', () => (this.qDirty = true));
    events.on('noStamina', () => { this.stFill.parentElement!.classList.remove('flash'); void this.stFill.offsetWidth; this.stFill.parentElement!.classList.add('flash'); });
    events.on('saved', () => { this.saveIcon.classList.remove('show'); void this.saveIcon.offsetWidth; this.saveIcon.classList.add('show'); });
    events.on('styleRank', (r: number, up: boolean) => { if (up && r >= 0) { this.styleEl.classList.remove('pop'); void this.styleEl.offsetWidth; this.styleEl.classList.add('pop'); } });
    events.on('execution', () => { this.splash.textContent = 'EXECUÇÃO!'; this.splash.classList.remove('show'); void this.splash.offsetWidth; this.splash.classList.add('show'); });
    events.on('xpGain', (n: number) => this.lootLine(`+${n} XP`, '#9fe8ff'));
  }
  private build() {
    const vit = h('div', { class: 'vitals' },
      this.lvl = h('div', { class: 'lvl' }, '1'),
      h('div', { class: 'bars' },
        h('div', { class: 'bar hp' }, this.hpLag = h('div', { class: 'lag' }), this.hpFill = h('div', { class: 'fill' }), this.shieldFill = h('div', { class: 'shield' }), this.hpText = h('div', { class: 'txt' })),
        h('div', { class: 'bar st' }, this.stFill = h('div', { class: 'fill' })),
        h('div', { class: 'bar xp' }, this.xpFill = h('div', { class: 'fill' })),
      ));
    const sk = h('div', { class: 'skills' });
    for (let i = 0; i < 3; i++) {
      const s = { el: h('div', { class: 'skill' + (i === 2 ? ' ult' : '') }), icon: h('div', { class: 'icon' }), cd: h('div', { class: 'cd' }), key: h('div', { class: 'key' }) };
      s.el.append(s.icon, s.cd, s.key); sk.append(s.el); this.skills.push(s);
    }
    this.enFill = h('div', { class: 'fill' });
    sk.append(h('div', { class: 'energy' }, this.enFill));
    this.potion = h('div', { class: 'potion' });
    sk.append(this.potion);
    this.mini = h('canvas', { class: 'minimap', width: 180, height: 180 });
    this.miniCtx = this.mini.getContext('2d')!;
    this.miniInfo = h('div', { class: 'mini-info' });
    this.tracker = h('div', { class: 'tracker' });
    this.bossBar = h('div', { class: 'bossbar hidden' },
      this.bossName = h('div', { class: 'name' }),
      h('div', { class: 'bar' }, this.bossLag = h('div', { class: 'lag' }), this.bossFill = h('div', { class: 'fill' })),
      h('div', { class: 'post' }, this.bossPost = h('div', { class: 'fill' })));
    this.prompt = h('div', { class: 'prompt hidden' });
    this.toasts = h('div', { class: 'toasts' });
    this.banner = h('div', { class: 'banner' });
    this.lootFeed = h('div', { class: 'lootfeed' });
    this.reticle = h('div', { class: 'reticle hidden' });
    this.fps = h('div', { class: 'fps hidden' });
    this.saveIcon = h('div', { class: 'saveicon' }, '✦ Jogo salvo');
    this.styleEl = h('div', { class: 'stylem hidden' }, this.styleRank = h('div', { class: 'srank' }), this.styleName = h('div', { class: 'sname' }), h('div', { class: 'sbar' }, this.styleFill = h('div', { class: 'fill' })), this.styleCombo = h('div', { class: 'scombo' }));
    this.execHint = h('div', { class: 'exechint hidden' }, 'Golpe pesado: EXECUÇÃO');
    this.splash = h('div', { class: 'splash' });
    this.chatFeed = h('div', { class: 'chatfeed' });
    this.netInfo = h('div', { class: 'netinfo hidden' });
    this.chatInput = h('input', { class: 'chatinput hidden', maxlength: '140', placeholder: 'Mensagem para a sala (Enter envia, Esc cancela)' }) as HTMLInputElement;
    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { this.game.online.sendChat(this.chatInput.value); this.closeChat(); }
      else if (e.key === 'Escape') this.closeChat();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !this.game.online.online || this.game.uiBlocking() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      e.preventDefault(); this.chatInput.classList.remove('hidden'); this.chatInput.value = ''; this.game.input.releasePointer(); setTimeout(() => this.chatInput.focus(), 0);
    });
    events.on('chat', () => this.renderChatFeed());
    this.root.append(vit, sk, h('div', { class: 'minimap-wrap' }, this.mini, this.miniInfo), this.tracker, this.bossBar, this.prompt, this.toasts, this.banner, this.lootFeed, this.reticle, this.fps, this.saveIcon, this.styleEl, this.execHint, this.splash, this.chatFeed, this.netInfo, this.chatInput);
  }
  styleEl!: HTMLDivElement; styleRank!: HTMLDivElement; styleName!: HTMLDivElement; styleFill!: HTMLDivElement; styleCombo!: HTMLDivElement; execHint!: HTMLDivElement; splash!: HTMLDivElement;
  chatFeed!: HTMLDivElement; netInfo!: HTMLDivElement; chatInput!: HTMLInputElement;
  private closeChat() { this.chatInput.classList.add('hidden'); this.chatInput.blur(); this.game.input.resetAll(); }
  private renderChatFeed() {
    clear(this.chatFeed);
    const now = performance.now();
    for (const c of this.game.online.chat.slice(-5)) {
      if (now - c.time > 15000) continue;
      this.chatFeed.append(h('div', { class: 'cline' }, c.name ? h('b', { style: { color: c.color } }, c.name + ': ') : null, h('span', { style: c.name ? {} : { color: c.color } }, c.text)));
    }
  }
  private netT = 0;
  private updateNet(dt: number) {
    this.netT -= dt; if (this.netT > 0) return; this.netT = 1;
    const on = this.game.online;
    this.netInfo.classList.toggle('hidden', on.status === 'off');
    this.netInfo.textContent = on.online ? `● Online · Sala ${on.code} · ${on.playerCount} jogador${on.playerCount > 1 ? 'es' : ''}` : on.status === 'connecting' ? '○ Conectando...' : on.status === 'error' ? '✕ Offline' : '';
    this.netInfo.classList.toggle('ok', on.online);
    this.renderChatFeed();
  }
  private updateStyle() {
    const st = this.game.style;
    const vis = st.rank >= 0 || st.combo >= 3;
    this.styleEl.classList.toggle('hidden', !vis);
    if (vis) {
      const r = RANKS[Math.max(0, st.rank)];
      this.styleRank.textContent = st.rank >= 0 ? r.l : '';
      this.styleName.textContent = st.rank >= 0 ? r.n : '';
      this.styleEl.style.setProperty('--sc', st.rank >= 0 ? r.c : '#9aa8b8');
      this.styleFill.style.width = st.progress() * 100 + '%';
      this.styleCombo.textContent = st.combo >= 2 ? `${st.combo} golpes` : '';
    }
    const p = this.game.player;
    this.execHint.classList.toggle('hidden', !(p.state !== 'skill' && p.executeTarget()));
  }
  show(v: boolean) { this.root.classList.toggle('hidden', !v); }
  toast(text: string, kind = '') {
    const el = h('div', { class: 'toast ' + kind }, text);
    this.toasts.prepend(el);
    while (this.toasts.children.length > 4) this.toasts.lastElementChild!.remove();
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4400);
  }
  showBanner(a: string, b: string, kind: string) {
    this.banner.className = 'banner show ' + kind;
    this.banner.innerHTML = '';
    this.banner.append(h('div', { class: 't1' }, a), h('div', { class: 't2' }, b));
    this.bannerT = kind === 'boss' ? 4.5 : 3.5;
  }
  private loot(l: LootResult, quiet: boolean) {
    if (l.gold > 0 && !quiet) this.lootLine(`◎ +${l.gold} ouro`, '#ffd060');
    else if (l.gold > 0) this.lootLine(`◎ +${l.gold}`, '#ffd060');
    for (const [id, n] of l.stacks) if (STACKS[id]) this.lootLine(`${STACKS[id].icon} ${STACKS[id].name} ×${n}`, STACKS[id].color);
    for (const g of l.gear) this.lootLine(`⚔ ${g.name}`, RARITY_COLORS[g.rarity], g.rarity >= 3);
  }
  lootLine(text: string, color: string, big = false) {
    const el = h('div', { class: 'loot' + (big ? ' big' : ''), style: { color } }, text);
    this.lootFeed.append(el);
    while (this.lootFeed.children.length > 7) this.lootFeed.firstElementChild!.remove();
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3200);
  }
  private addDmg(pos: THREE.Vector3, v: number, type: string) {
    const label = type === 'parry' ? 'APARADO!' : type === 'dodge' ? 'ESQUIVA!' : type === 'broken' ? 'QUEBRA!' : type === 'blocked' ? `${v}` : `${v}`;
    const el = h('div', { class: 'dmg ' + type }, label) as HTMLDivElement;
    this.root.append(el);
    this.dmg.push({ el, pos: pos.clone(), t: 0, vx: (Math.random() - 0.5) * 40 });
    if (this.dmg.length > 40) { this.dmg[0].el.remove(); this.dmg.shift(); }
  }
  private project(p: THREE.Vector3): [number, number, boolean] {
    _p.copy(p).project(this.game.engine.camera);
    const w = window.innerWidth, hh = window.innerHeight;
    return [(_p.x * 0.5 + 0.5) * w, (-_p.y * 0.5 + 0.5) * hh, _p.z < 1 && _p.z > -1];
  }
  update(dt: number) {
    const g = this.game, p = g.player, d = g.data;
    if (!g.started) return;
    this.updateStyle();
    this.updateNet(dt);
    // vitals
    const hpR = Math.max(0, p.hp / p.maxHp);
    this.hpFill.style.width = hpR * 100 + '%';
    this.hpLagV = hpR > this.hpLagV ? hpR : Math.max(hpR, this.hpLagV - dt * 0.4);
    this.hpLag.style.width = this.hpLagV * 100 + '%';
    this.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    this.shieldFill.style.width = p.shieldHp > 0 ? Math.min(100, p.shieldHp / p.maxHp * 100) + '%' : '0';
    this.stFill.style.width = Math.max(0, p.stamina / p.maxStamina) * 100 + '%';
    this.stFill.parentElement!.style.width = Math.min(360, 160 + p.maxStamina * 0.9) + 'px';
    this.xpFill.style.width = (d.xp / d.xpToNext()) * 100 + '%';
    this.lvl.textContent = String(d.level);
    this.hpFill.parentElement!.classList.toggle('low', hpR < 0.25);
    // skills
    const keys = ['skill1', 'skill2', 'skill3'];
    for (let i = 0; i < 3; i++) {
      const id = d.equippedSkills[i]; const s = this.skills[i];
      const def = id ? ACTIVE_SKILLS[id] : null;
      s.icon.textContent = def ? def.icon : '·';
      s.icon.style.color = def ? hex(def.color) : '#555';
      s.key.textContent = keyLabel(settings.bindings[keys[i]]?.[0] ?? '');
      let r = 0;
      if (def && def.ult) r = 1 - p.energy / 100;
      else if (def) r = (p.cooldowns[id] ?? 0) / (def.cd * d.cooldownMul());
      s.cd.style.height = Math.max(0, Math.min(1, r)) * 100 + '%';
      s.el.classList.toggle('ready', !!def && r <= 0);
      s.el.title = def?.name ?? 'Vazio';
    }
    this.enFill.style.width = p.energy + '%';
    this.enFill.parentElement!.classList.toggle('full', p.energy >= 100);
    const pc = (d.stacks.potion || 0) + (d.stacks.potion_big || 0);
    this.potion.textContent = `⚗ ${pc}`;
    this.potion.classList.toggle('empty', pc === 0);
    // boss bar
    if (this.boss) {
      const b = this.boss; const r = Math.max(0, b.hp / b.maxHp);
      this.bossFill.style.width = r * 100 + '%';
      this.bossLagV = Math.max(r, this.bossLagV - dt * 0.25); this.bossLag.style.width = this.bossLagV * 100 + '%';
      this.bossPost.style.width = (b.posture / b.maxPosture) * 100 + '%';
      this.bossPost.parentElement!.classList.toggle('broken', b.state === 'broken');
      if (b.dead) { this.boss = null; setTimeout(() => this.bossBar.classList.add('hidden'), 1500); }
    }
    // prompt
    const it = g.interactTarget;
    if (it && !g.uiBlocking()) { this.prompt.classList.remove('hidden'); this.prompt.textContent = `${g.input.touchActive ? '✋' : `[${keyLabel(settings.bindings.interact[0])}]`} ${it.label}`; (this.prompt as any).act = it.act; }
    else this.prompt.classList.add('hidden');
    // banner
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.banner.classList.remove('show'); }
    // tracker
    if (this.qDirty) this.renderTracker();
    // numbers
    for (let i = this.dmg.length - 1; i >= 0; i--) {
      const n = this.dmg[i]; n.t += dt;
      const [x, y, vis] = this.project(n.pos);
      n.el.style.transform = `translate(${x + n.vx * n.t}px, ${y - n.t * 60}px) translate(-50%,-50%) scale(${n.t < 0.1 ? 1.4 - n.t * 4 : 1})`;
      n.el.style.opacity = String(vis ? Math.min(1, (0.9 - n.t) * 4) : 0);
      if (n.t > 0.9) { n.el.remove(); this.dmg.splice(i, 1); }
    }
    this.updateEnemyBars();
    // lock reticle
    const lt = p.lockTarget;
    if (lt && !lt.dead) {
      const [x, y, vis] = this.project(_p.set(lt.pos.x, lt.pos.y + lt.height * 0.6, lt.pos.z));
      this.reticle.classList.toggle('hidden', !vis);
      this.reticle.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%)`;
    } else this.reticle.classList.add('hidden');
    this.drawMinimap();
    // fps
    this.fps.classList.toggle('hidden', !settings.showFps);
    if (settings.showFps) { this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps.textContent = `${Math.round(this.fpsN / this.fpsAcc)} FPS · ${g.engine.renderer.info.render.calls} draws`; this.fpsAcc = 0; this.fpsN = 0; } }
  }
  renderTracker() {
    this.qDirty = false;
    const g = this.game;
    this.tracker.innerHTML = '';
    const list = g.quests.active().slice(0, 3);
    const tr = g.quests.tracked();
    for (const a of list) {
      const cnt = a.s.count && a.s.count > 1 ? ` (${Math.min(a.st.progress, a.s.count)}/${a.s.count})` : '';
      this.tracker.append(h('div', { class: 'tq ' + a.q.type + (tr && tr.q.id === a.q.id ? ' tracked' : '') }, h('div', { class: 'qn' }, a.q.name), h('div', { class: 'qs' }, a.s.text + cnt)));
    }
  }
  private updateEnemyBars() {
    const g = this.game, p = g.player;
    for (const b of this.bars) b.used = false;
    let idx = 0;
    const list: Enemy[] = g.enemies;
    for (const e of list) {
      if (e.dead) continue;
      const dd = e.pos.distanceToSquared(p.pos);
      if (dd > 32 * 32) continue;
      const show = e.hp < e.maxHp || e.posture > 0 || p.lockTarget === e || e.def.elite || e.miniboss || e.state !== 'idle';
      if (!show) continue;
      const [x, y, vis] = this.project(_p.set(e.pos.x, e.pos.y + e.height * e.root.scale.x * 1.0 + 0.5, e.pos.z));
      if (!vis) continue;
      let b = this.bars[idx];
      if (!b) {
        const fill = h('div', { class: 'f' }), post = h('div', { class: 'p' }), name = h('div', { class: 'n' });
        const el = h('div', { class: 'ebar' }, name, h('div', { class: 'hpb' }, fill), h('div', { class: 'pb' }, post));
        this.root.append(el);
        b = { el, fill, post, name, used: true }; this.bars.push(b);
      }
      idx++;
      b.used = true;
      b.el.style.display = 'block';
      b.el.style.transform = `translate(${x}px, ${y}px) translate(-50%,-100%)`;
      b.fill.style.width = (e.hp / e.maxHp) * 100 + '%';
      b.post.style.width = (e.posture / e.maxPosture) * 100 + '%';
      const elite = e.def.elite || e.miniboss;
      b.name.textContent = (elite || p.lockTarget === e) ? `${e.def.name} · Nv ${e.level}` : `Nv ${e.level}`;
      b.el.classList.toggle('elite', !!elite);
      b.el.classList.toggle('broken', e.state === 'broken');
    }
    for (const b of this.bars) if (!b.used) b.el.style.display = 'none';
  }
  private drawMinimap() {
    const g = this.game, ctx = this.miniCtx, p = g.player.pos;
    const W = 180, R = 90;
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 2, 0, Math.PI * 2); ctx.clip();
    if (g.dungeon) {
      ctx.fillStyle = '#0b0b12'; ctx.fillRect(0, 0, W, W);
      const sc = 0.9;
      for (const r of g.dungeon.rooms as any[]) {
        if (!r.visited && Math.hypot(r.cx - p.x, r.cz - p.z) > 60) continue;
        const x = R + (r.cx - p.x) * sc, y = R + (r.cz - p.z) * sc;
        ctx.fillStyle = r.type === 'boss' ? '#5a1a2a' : r.state === 'cleared' ? '#2a3a4a' : '#3a2a3a';
        ctx.fillRect(x - r.half * sc, y - r.half * sc, r.half * 2 * sc, r.half * 2 * sc);
        ctx.strokeStyle = '#8aa'; ctx.lineWidth = 1; ctx.strokeRect(x - r.half * sc, y - r.half * sc, r.half * 2 * sc, r.half * 2 * sc);
      }
      for (const c of g.objects.chests) if (c.inDungeon && !c.opened) this.dot(ctx, R + (c.pos.x - p.x) * sc, R + (c.pos.z - p.z) * sc, '#ffd060', 3);
      this.miniInfo.textContent = g.dungeon.def.id === 'labyrinth' ? `${g.dungeon.def.name} · Andar ${g.dungeon.floor}` : g.dungeon.def.name;
    } else {
      if (!this.mapImg) this.mapImg = g.terrain.renderMapCanvas(512);
      const scale = 512 / (WORLD_HALF * 2); // px per unit on map image
      const view = 240; // world units across minimap
      const sx = (p.x + WORLD_HALF) * scale - (view * scale) / 2, sy = (p.z + WORLD_HALF) * scale - (view * scale) / 2;
      ctx.drawImage(this.mapImg, sx, sy, view * scale, view * scale, 0, 0, W, W);
      const k = W / view;
      const toM = (x: number, z: number): [number, number] => [R + (x - p.x) * k, R + (z - p.z) * k];
      for (const s of SETTLEMENTS) { const [x, y] = toM(s.x, s.z); this.icon(ctx, x, y, '⌂', '#fff4d0'); }
      for (const w of WAYPOINTS) { const [x, y] = toM(w.x, w.z); this.icon(ctx, x, y, '◈', g.data.waypoints.includes(w.id) ? '#80e8ff' : '#6a7a8a'); }
      for (const de of DUNGEON_ENTRANCES) { const [x, y] = toM(de.x, de.z); this.icon(ctx, x, y, '☗', '#ff9a7a'); }
      for (const e of g.enemies) if (!e.dead) { const [x, y] = toM(e.pos.x, e.pos.z); this.dot(ctx, x, y, e.def.elite ? '#ff9020' : '#ff4040', e.def.elite ? 3.5 : 2.5); }
      for (const n of g.npcs) if (n.markerKind) { const [x, y] = toM(n.pos.x, n.pos.z); this.icon(ctx, x, y, n.markerKind === 'turnin' ? '?' : '!', '#ffd040'); }
      if (g.eventMarker) { const [x, y] = toM(g.eventMarker.x, g.eventMarker.z); this.edgeIcon(ctx, x, y, '✸', '#ff80c0', R); }
      const reg = ['Vale', 'Gelofrio', 'Solcinza', 'Lumebruma', 'Altocéu'];
      const hh = Math.floor(g.sky.time), mm = Math.floor((g.sky.time % 1) * 60);
      this.miniInfo.textContent = `${reg[Math.max(0, g.region)]} · ${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')} · ${WEATHER_NAMES[g.weather.kind]}`;
    }
    const qt = g.questTarget();
    if (qt) { const k = g.dungeon ? 0.9 : W / 240; this.edgeIcon(ctx, R + (qt.x - p.x) * k, R + (qt.z - p.z) * k, '◆', '#ffd040', R); }
    ctx.restore();
    // player arrow (facing)
    ctx.save(); ctx.translate(R, R); ctx.rotate(-g.player.facing + Math.PI);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // view cone
    ctx.save(); ctx.translate(R, R); ctx.rotate(-g.cam.yaw);
    const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, 40); grd.addColorStop(0, 'rgba(255,255,255,0.25)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 40, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  private dot(ctx: CanvasRenderingContext2D, x: number, y: number, c: string, r: number) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  private icon(ctx: CanvasRenderingContext2D, x: number, y: number, t: string, c: string) { ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); }
  private edgeIcon(ctx: CanvasRenderingContext2D, x: number, y: number, t: string, c: string, R: number) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy);
    if (d > R - 10) { x = R + dx / d * (R - 10); y = R + dy / d * (R - 10); }
    this.icon(ctx, x, y, t, c);
  }
}
