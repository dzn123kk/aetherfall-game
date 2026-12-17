import type { Game, UIHooks } from '../game/Game';
import { h, clear, fmtTime } from './dom';
import { HUD } from './HUD';
import { Menus } from './Menus';
import { DLine } from '../data/story';
import { settings, isTouchDevice, saveSettings } from '../core/Settings';
import { audio } from '../audio/Audio';
import { Save } from '../rpg/Save';
import { ACTIVE_SKILLS } from '../data/skills';

export class UI implements UIHooks {
  root: HTMLDivElement;
  hud: HUD;
  menus: Menus;
  dlg: HTMLDivElement; dlgName!: HTMLDivElement; dlgText!: HTMLDivElement; dlgChoices!: HTMLDivElement;
  dlgLines: DLine[] = []; dlgIdx = 0; dlgDone: (() => void) | null = null; dlgChars = 0; dlgFull = ''; dlgOpen = false; dlgBranchEnd = -1;
  title: HTMLDivElement; loadingEl: HTMLDivElement; loadBar!: HTMLDivElement; loadText!: HTMLDivElement;
  overlay: HTMLDivElement;
  touch: HTMLDivElement | null = null;
  overlayOpen = false;
  touchInteract: HTMLButtonElement | null = null;
  touchSkills: HTMLButtonElement[] = [];
  constructor(public game: Game) {
    this.root = h('div', { class: 'ui' });
    document.body.append(this.root);
    this.hud = new HUD(game, this.root);
    this.menus = new Menus(game, this.root);
    this.dlg = h('div', { class: 'dialogue hidden' });
    this.buildDialogue();
    this.overlay = h('div', { class: 'overlay hidden' });
    this.title = h('div', { class: 'title hidden' });
    this.loadingEl = h('div', { class: 'loading' },
      h('div', { class: 'logo small' }, 'AETHERFALL'),
      h('div', { class: 'lbar' }, this.loadBar = h('div', { class: 'fill' })),
      this.loadText = h('div', { class: 'ltext' }, 'Carregando...'));
    this.root.append(this.dlg, this.overlay, this.title, this.loadingEl);
    if (isTouchDevice() || settings.forceTouch) this.buildTouch();
    this.buildRotateGuard();
  }
  // ------------------------------------------------------------------ UIHooks
  portrait = false;
  /** The game is landscape-only on phones and tablets: cover the screen and pause while held upright. */
  private buildRotateGuard() {
    const el = h('div', { class: 'rotate' }, h('div', { class: 'rphone' }), h('div', { class: 'rtxt' }, 'Gire o aparelho'), h('div', { class: 'rsub' }, 'AETHERFALL é jogado com a tela deitada'));
    document.body.append(el);
    const mq = window.matchMedia('(orientation: portrait)');
    const check = () => { this.portrait = isTouchDevice() && mq.matches; el.classList.toggle('show', this.portrait); };
    mq.addEventListener?.('change', check); window.addEventListener('resize', check); check();
    // on the first touch, go fullscreen and lock to landscape where the browser allows it
    const lock = () => {
      if (!isTouchDevice()) return;
      try {
        const de = document.documentElement as any;
        const p = de.requestFullscreen?.({ navigationUI: 'hide' }) ?? de.webkitRequestFullscreen?.();
        Promise.resolve(p).then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {});
      } catch { /* not supported */ }
    };
    window.addEventListener('pointerdown', lock, { once: true });
  }
  blocking() { return this.portrait || this.menus.open || this.dlgOpen || this.overlayOpen || !this.title.classList.contains('hidden'); }
  loading(p: number, text: string) { this.loadingEl.classList.remove('hidden'); this.loadBar.style.width = Math.round(p * 100) + '%'; this.loadText.textContent = text; }
  hideLoading() { this.loadingEl.classList.add('fade'); setTimeout(() => this.loadingEl.classList.add('hidden'), 700); }
  titleVisible(v: boolean) {
    this.title.classList.toggle('hidden', !v);
    this.hud.show(!v);
    if (this.touch) this.touch.classList.toggle('hidden', v);
    if (v) this.renderTitle();
  }
  previewing() { return this.menus.previewing(); }
  openStation(kind: 'shop' | 'smith' | 'alchemy' | 'enchant' | 'wardrobe', shop?: string) { this.menus.showStation(kind, shop); }
  showDialogue(lines: DLine[], done: () => void) {
    this.dlgLines = lines; this.dlgIdx = 0; this.dlgDone = done; this.dlgOpen = true; this.dlgBranchEnd = -1;
    this.dlg.classList.remove('hidden');
    this.hud.root.classList.add('dim');
    this.showLine();
  }
  showDeath(onRespawn: () => void) {
    this.overlayOpen = true;
    clear(this.overlay);
    const go = () => { this.overlayOpen = false; this.overlay.classList.add('hidden'); onRespawn(); };
    this.overlay.className = 'overlay death';
    this.overlay.append(h('div', { class: 'dt' }, 'VOCÊ CAIU'), h('div', { class: 'ds' }, 'A luz do Éter ainda não o abandonou.'), h('button', { class: 'btn primary big', onclick: go }, 'Renascer'));
    audio.play('hurt', 0.6, 0.5);
  }
  credits(onDone: () => void) {
    this.overlayOpen = true;
    clear(this.overlay);
    this.overlay.className = 'overlay credits';
    const roll = h('div', { class: 'roll' },
      h('div', { class: 'logo' }, 'AETHERFALL'),
      h('p', {}, 'Os cinco Corações de Éter brilham novamente.'), h('p', {}, 'A Espiral Partida silencia. Os cinco reinos respiram.'),
      h('h3', {}, 'Elenco'), h('p', {}, `${this.game.data.name} — o último cavaleiro da Ordem da Lâmina Etérea`), h('p', {}, 'Lyra Vennick — Arquivista'), h('p', {}, 'Mestre Corvin — Ferreiro'), h('p', {}, 'Jarl Ingrid · Rainha-Mercadora Sefa · Mãe Brina · Capitã Idris'), h('p', {}, "Aldric Vennick — o Irmão Vesper · Vael'Zhar, a Corrupção Ancestral"),
      h('h3', {}, 'Sua jornada'), h('p', {}, `Nível ${this.game.data.level} · ${this.game.data.counters.kills || 0} inimigos derrotados · ${this.game.data.chests.length} baús · ${fmtTime(this.game.data.playtime)}`),
      h('h3', {}, 'Mas a história continua...'), h('p', {}, 'O Labirinto Abissal se renova todos os dias. Os guardiões ascendidos aguardam desafiantes. Fale com Lyra para iniciar uma Ascensão.'),
      h('p', { class: 'end' }, 'Obrigado por jogar.'));
    const btn = h('button', { class: 'btn', onclick: () => { this.overlayOpen = false; this.overlay.classList.add('hidden'); onDone(); } }, 'Continuar jogando');
    this.overlay.append(roll, btn);
    audio.setTheme('title');
  }
  // ------------------------------------------------------------------ dialogue
  private buildDialogue() {
    this.dlgName = h('div', { class: 'dname' });
    this.dlgText = h('div', { class: 'dtext' });
    this.dlgChoices = h('div', { class: 'dchoices' });
    const box = h('div', { class: 'dbox' }, this.dlgName, this.dlgText, this.dlgChoices, h('div', { class: 'dhint' }, '▼'));
    this.dlg.append(box);
    this.dlg.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.dchoices')) return; this.advance(); });
  }
  private showLine() {
    const l = this.dlgLines[this.dlgIdx];
    if (!l) return this.endDialogue();
    const name = l.s.replace('{player}', this.game.data.name);
    this.dlgName.textContent = name;
    this.dlgName.classList.toggle('player', l.s === '{player}');
    this.dlgFull = l.t.replace(/\{player\}/g, this.game.data.name);
    this.dlgChars = 0;
    this.dlgText.textContent = '';
    clear(this.dlgChoices);
    audio.play('ui', 0.25, 1.2);
  }
  private showChoices() {
    const l = this.dlgLines[this.dlgIdx];
    if (!l?.choices || this.dlgChoices.childElementCount) return;
    l.choices.forEach((c, i) => {
      this.dlgChoices.append(h('button', { class: 'choice', onclick: (e: Event) => { e.stopPropagation(); this.choose(i); } }, `${i + 1}. ${c.t}`));
    });
  }
  private choose(i: number) {
    const l = this.dlgLines[this.dlgIdx];
    const c = l.choices![i];
    audio.play('ui', 0.5);
    if (c.action) { const a = c.action; this.endDialogue(); this.game.dialogueAction(a); return; }
    if (c.next !== undefined) {
      this.dlgBranchEnd = Math.max(...l.choices!.filter((x) => x.next !== undefined).map((x) => x.next!));
      this.dlgIdx = c.next; this.showLine(); (this as any).inBranch = true; return;
    }
    this.endDialogue();
  }
  private advance() {
    if (!this.dlgOpen) return;
    if (this.dlgChars < this.dlgFull.length) { this.dlgChars = this.dlgFull.length; return; }
    const l = this.dlgLines[this.dlgIdx];
    if (l?.choices) return; // must choose
    if ((this as any).inBranch) { (this as any).inBranch = false; this.dlgIdx = this.dlgBranchEnd + 1; }
    else this.dlgIdx++;
    if (this.dlgIdx >= this.dlgLines.length) this.endDialogue(); else this.showLine();
  }
  private endDialogue() {
    this.dlgOpen = false; (this as any).inBranch = false;
    this.dlg.classList.add('hidden');
    this.hud.root.classList.remove('dim');
    this.game.input.resetAll();
    this.game.input.wantPointerLock = true;
    const cb = this.dlgDone; this.dlgDone = null; cb?.();
  }
  // ------------------------------------------------------------------ title
  renderTitle() {
    clear(this.title);
    const meta = Save.meta();
    const panel = h('div', { class: 'tpanel' });
    const start = (fn: () => void) => { audio.init(); audio.resume(); audio.applyVolumes(); fn(); };
    if (meta) panel.append(h('button', { class: 'btn primary big', onclick: () => start(() => { const d = Save.load(); this.game.startGame(d); }) }, 'Continuar', h('small', {}, `${meta.name} · Nível ${meta.level} · ${fmtTime(meta.playtime)}`)));
    panel.append(h('button', { class: 'btn big' + (meta ? '' : ' primary'), onclick: () => start(() => this.newGameDialog(!!meta)) }, 'Novo Jogo'));
    panel.append(h('button', { class: 'btn big', onclick: () => start(() => { this.menus.onClose = () => this.titleVisible(true); this.title.classList.add('hidden'); this.menus.show('settings'); }) }, 'Ajustes'));
    panel.append(h('button', { class: 'btn big', onclick: () => start(() => this.aboutDialog()) }, 'Sobre'));
    this.title.append(h('div', { class: 'tlogo' }, h('div', { class: 'logo' }, 'AETHERFALL'), h('div', { class: 'tsub' }, 'A Queda do Éter')), panel,
      h('div', { class: 'tfoot' }, isTouchDevice() ? 'Toque para jogar · Tela deitada' : 'WASD mover · Mouse câmera · Clique ataca · Shift esquiva · Q bloqueia · Esc/P menu'));
    this.title.addEventListener('pointerdown', () => { audio.init(); audio.resume(); audio.setTheme('title'); }, { once: true });
  }
  private newGameDialog(hasSave: boolean) {
    clear(this.title);
    const inp = h('input', { class: 'name', maxlength: '16', value: 'Kael', placeholder: 'Nome do cavaleiro' }) as HTMLInputElement;
    const warn = h('div', { class: 'tlabel', style: 'color:#ffb070;display:none' }, 'Já existe um jogo salvo. Começar de novo substituirá o progresso — clique novamente para confirmar.');
    let armed = !hasSave;
    const go = () => { const name = inp.value.trim() || 'Kael'; if (!armed) { armed = true; warn.style.display = 'block'; return; } Save.clear(); this.game.startGame(null, name); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    this.title.append(h('div', { class: 'tlogo' }, h('div', { class: 'logo' }, 'AETHERFALL')), h('div', { class: 'tpanel' },
      h('div', { class: 'tlabel' }, 'Como se chama o último cavaleiro da Ordem?'), inp,
      warn, h('button', { class: 'btn primary big', onclick: go }, 'Começar a jornada'),
      h('button', { class: 'btn', onclick: () => this.renderTitle() }, 'Voltar')));
    setTimeout(() => inp.focus(), 50);
  }
  private aboutDialog() {
    clear(this.title);
    this.title.append(h('div', { class: 'tlogo' }, h('div', { class: 'logo' }, 'AETHERFALL')), h('div', { class: 'tpanel about' },
      h('p', {}, 'Sete anos atrás, a Ordem da Lâmina Etérea caiu na Espiral Partida. Você é o último cavaleiro. Atravesse cinco reinos, conquiste masmorras ancestrais, derrote seus guardiões e recupere os Corações de Éter antes que a corrupção consuma o mundo.'),
      h('p', {}, 'Mundo, personagens, música e efeitos são gerados proceduralmente no navegador com Three.js e Web Audio.'),
      h('button', { class: 'btn', onclick: () => this.renderTitle() }, 'Voltar')));
  }
  // ------------------------------------------------------------------ touch controls
  private buildTouch() {
    const inp = this.game.input;
    inp.touchActive = true;
    const t = h('div', { class: 'touch hidden' });
    this.touch = t;
    const sc = settings.touchButtonScale;
    t.style.setProperty('--tb', String(sc));
    // joystick
    const knob = h('div', { class: 'knob' });
    const stick = h('div', { class: 'stick' }, knob);
    const look = h('div', { class: 'lookpad' });
    t.append(look, stick);
    let stickId = -1, sx = 0, sy = 0;
    const R = 56 * sc;
    stick.addEventListener('touchstart', (e) => { const tt = e.changedTouches[0]; stickId = tt.identifier; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; e.preventDefault(); this.moveStick(tt.clientX - sx, tt.clientY - sy, R, knob); }, { passive: false });
    stick.addEventListener('touchmove', (e) => { for (const tt of Array.from(e.changedTouches)) if (tt.identifier === stickId) this.moveStick(tt.clientX - sx, tt.clientY - sy, R, knob); e.preventDefault(); }, { passive: false });
    const endStick = (e: TouchEvent) => { for (const tt of Array.from(e.changedTouches)) if (tt.identifier === stickId) { stickId = -1; inp.moveX = 0; inp.moveY = 0; knob.style.transform = ''; inp.virtualUp('dodge'); } };
    stick.addEventListener('touchend', endStick); stick.addEventListener('touchcancel', endStick);
    // look pad
    const lookIds = new Map<number, [number, number]>();
    look.addEventListener('touchstart', (e) => { for (const tt of Array.from(e.changedTouches)) lookIds.set(tt.identifier, [tt.clientX, tt.clientY]); e.preventDefault(); }, { passive: false });
    look.addEventListener('touchmove', (e) => { for (const tt of Array.from(e.changedTouches)) { const p = lookIds.get(tt.identifier); if (!p) continue; inp.lookX += (tt.clientX - p[0]) * 1.6; inp.lookY += (tt.clientY - p[1]) * 1.6; lookIds.set(tt.identifier, [tt.clientX, tt.clientY]); } e.preventDefault(); }, { passive: false });
    const endLook = (e: TouchEvent) => { for (const tt of Array.from(e.changedTouches)) lookIds.delete(tt.identifier); };
    look.addEventListener('touchend', endLook); look.addEventListener('touchcancel', endLook);
    // buttons
    const btn = (cls: string, label: string, action: string) => {
      const b = h('button', { class: 'tbtn ' + cls }, label) as HTMLButtonElement;
      b.addEventListener('touchstart', (e) => { e.preventDefault(); inp.virtualDown(action); b.classList.add('on'); }, { passive: false });
      const up = (e: Event) => { e.preventDefault(); inp.virtualUp(action); b.classList.remove('on'); };
      b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
      t.append(b);
      return b;
    };
    btn('atk', '⚔', 'light'); btn('heavy', '✦', 'heavy'); btn('dodge', '➤', 'dodge'); btn('jump', '⤒', 'jump'); btn('block', '⛨', 'block');
    this.touchSkills = [btn('sk1', '1', 'skill1'), btn('sk2', '2', 'skill2'), btn('sk3', '★', 'skill3')];
    btn('lock', '◎', 'lock'); btn('mount', '♞', 'mount'); btn('potion', '⚗', 'potion');
    this.touchInteract = btn('interact', '✋', 'interact');
    const top = h('div', { class: 'ttop' });
    for (const [lab, tab] of [['☰', 'system'], ['🗺', 'map'], ['🎒', 'inventory'], ['✧', 'skills'], ['📜', 'journal']] as const) top.append(h('button', { class: 'tsmall', ontouchstart: (e: Event) => { e.preventDefault(); this.menus.open ? this.menus.close() : this.menus.show(tab as any); } }, lab));
    t.append(top);
    this.root.append(t);
  }
  private moveStick(dx: number, dy: number, R: number, knob: HTMLElement) {
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const inp = this.game.input;
    inp.moveX = dx / R; inp.moveY = -dy / R;
    if (l > R * 1.25) inp.virtualDown('dodge'); else inp.virtualUp('dodge');
  }
  // ------------------------------------------------------------------ per frame
  update(dt: number) {
    const g = this.game, inp = g.input;
    if (g.started && !this.overlayOpen && this.title.classList.contains('hidden')) {
      if (this.dlgOpen) {
        if (this.dlgChars < this.dlgFull.length) { this.dlgChars = Math.min(this.dlgFull.length, this.dlgChars + dt * 55); this.dlgText.textContent = this.dlgFull.slice(0, Math.floor(this.dlgChars)); }
        else this.showChoices();
        const l = this.dlgLines[this.dlgIdx];
        if (l?.choices) { for (let i = 0; i < l.choices.length; i++) if (inp.isCodeDown('Digit' + (i + 1)) && this.dlgChars >= this.dlgFull.length) { this.choose(i); break; } }
        else if (inp.pressed('interact') || inp.pressed('jump') || inp.isCodeDown('Enter') && !(this as any).enterHeld) this.advance();
        (this as any).enterHeld = inp.isCodeDown('Enter');
      } else {
        const tabs: [string, any][] = [['inventory', 'inventory'], ['map', 'map'], ['skills', 'skills'], ['journal', 'journal'], ['character', 'character']];
        for (const [act, tab] of tabs) if (inp.pressed(act)) { if (this.menus.open && this.menus.tab === tab && !this.menus.station) this.menus.close(); else this.menus.show(tab); }
        if (inp.pressed('menu')) { if (this.menus.open) this.menus.close(); else this.menus.show('system'); }
      }
      this.hud.update(dt);
      if (this.touch) {
        this.touchInteract?.classList.toggle('hidden', !g.interactTarget);
        const d = g.data;
        this.touchSkills.forEach((b, i) => { const id = d.equippedSkills[i]; b.textContent = id ? ACTIVE_SKILLS[id].icon : '·'; const r = id ? (ACTIVE_SKILLS[id].ult ? (g.player.energy >= 100 ? 0 : 1) : (g.player.cooldowns[id] ?? 0)) : 1; b.classList.toggle('cd', r > 0); });
      }
    }
    if (settings.forceTouch && !this.touch) { this.buildTouch(); this.touch!.classList.toggle('hidden', !g.started); saveSettings(); }
  }
}
