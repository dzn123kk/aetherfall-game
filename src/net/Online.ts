import * as THREE from 'three';
import type { DataConnection, Peer as PeerT } from 'peerjs';
import type { Game } from '../game/Game';
import { events } from '../core/Events';
import { audio } from '../audio/Audio';
import { RemotePlayer, NetLook, EMOTES } from './RemotePlayer';
import { getLook } from '../data/skins';
import { ELEMENT_COLORS, RARITY_COLORS } from '../data/items';
import type { Swing, AttackDef } from '../combat/Moves';
import { WAYPOINTS } from '../data/world';

/**
 * Online co-op over WebRTC (PeerJS). One player hosts a room identified by a short code;
 * friends join with the code. The host relays messages between guests (star topology).
 * Each device simulates its own world; avatars, swings, skills, chat and emotes are shared,
 * and a friend's sword swings also strike the enemies near them on your screen.
 */
const PREFIX = 'aetherfall-room-';
const MAX_PLAYERS = 6;
type Msg = { t: string; id: string; [k: string]: any };
export interface ChatLine { name: string; text: string; color: string; time: number }

export class Online {
  peer: PeerT | null = null;
  conns = new Map<string, DataConnection>();
  remotes = new Map<string, RemotePlayer>();
  isHost = false; code = ''; myId = '';
  status: 'off' | 'connecting' | 'online' | 'error' = 'off';
  error = '';
  chat: ChatLine[] = [];
  private sendT = 0;
  private colors = ['#ffd070', '#7ad0ff', '#7aff9a', '#ff8ab0', '#c08aff', '#ffb070'];
  constructor(public game: Game) {
    events.on('localSwing', (sw: Swing, dur: number, a: AttackDef, dmg: number) => this.broadcast({ t: 'sw', sw, dur, heavy: !!a.heavy, dmg, post: a.posture, range: a.range + 0.6, arc: a.arc, spin: !!a.spin }));
    events.on('localSkill', (id: string, power: number) => this.broadcast({ t: 'sk', sk: id, power }));
    events.on('lookChanged', () => this.sendHello());
    events.on('equipChanged', () => this.sendHello());
    events.on('levelup', () => this.sendHello());
  }
  get online() { return this.status === 'online'; }
  get playerCount() { return this.remotes.size + (this.online ? 1 : 0); }

  private peerOptions(): any {
    // ?peer=host:port lets a self-hosted PeerJS server be used (handy for local testing).
    const q = new URLSearchParams(location.search).get('peer');
    if (q) { const [host, port] = q.split(':'); return { host, port: parseInt(port || '9000', 10), path: '/', secure: location.protocol === 'https:' && host !== 'localhost', debug: 0 }; }
    return { debug: 0 };
  }
  private async makePeer(id?: string): Promise<PeerT> {
    const { Peer } = await import('peerjs');
    return id ? new Peer(id, this.peerOptions()) : new Peer(this.peerOptions());
  }
  private newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }

  async host() {
    if (this.status !== 'off' && this.status !== 'error') return;
    this.status = 'connecting'; this.error = ''; this.isHost = true; this.emitState();
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = this.newCode();
      try {
        const peer = await this.makePeer(PREFIX + code.toLowerCase());
        const ok = await new Promise<boolean>((res) => {
          peer.on('open', () => res(true));
          peer.on('error', (e: any) => { if (this.status === 'connecting') { peer.destroy(); res(e?.type === 'unavailable-id' ? false : (this.fail(e), true)); } else this.onPeerError(e); });
        });
        if (!ok) continue;
        if (this.status !== 'connecting') return;
        this.peer = peer; this.code = code; this.myId = peer.id; this.status = 'online';
        peer.on('connection', (c) => this.acceptGuest(c));
        peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* ignore */ } });
        this.sys(`Sala criada! Código: ${code}. Passe o código para seus amigos.`);
        audio.play('quest', 0.5);
        this.emitState();
        return;
      } catch (e) { this.fail(e); return; }
    }
    this.fail({ message: 'Não foi possível criar a sala. Tente de novo.' });
  }
  async join(code: string) {
    code = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) { this.error = 'Digite o código da sala.'; this.emitState(); return; }
    if (this.status !== 'off' && this.status !== 'error') return;
    this.status = 'connecting'; this.error = ''; this.isHost = false; this.code = code; this.emitState();
    try {
      const peer = await this.makePeer();
      this.peer = peer;
      peer.on('error', (e: any) => this.onPeerError(e));
      peer.on('open', (id) => {
        this.myId = id;
        const c = peer.connect(PREFIX + code.toLowerCase(), { reliable: true, metadata: { v: 1 } });
        const to = setTimeout(() => { if (this.status === 'connecting') this.fail({ message: 'A sala não respondeu. Confira o código.' }); }, 15000);
        c.on('open', () => { clearTimeout(to); this.status = 'online'; this.setupConn(c); this.sendHello(); this.sys(`Conectado à sala ${code}.`); audio.play('quest', 0.5); this.emitState(); });
        c.on('error', (e) => this.fail(e));
      });
    } catch (e) { this.fail(e); }
  }
  private acceptGuest(c: DataConnection) {
    if (this.conns.size >= MAX_PLAYERS - 1) { c.on('open', () => { c.send({ t: 'full', id: this.myId }); setTimeout(() => c.close(), 300); }); return; }
    c.on('open', () => {
      this.setupConn(c);
      // introduce everyone already here to the newcomer
      c.send(this.helloMsg());
      for (const r of this.remotes.values()) c.send({ t: 'hello', id: r.id, name: r.name, level: r.level, look: r.look });
    });
  }
  private setupConn(c: DataConnection) {
    this.conns.set(c.peer, c);
    c.on('data', (d) => this.onData(c.peer, d as Msg));
    c.on('close', () => this.onClose(c.peer));
    c.on('error', () => this.onClose(c.peer));
  }
  private onClose(peerId: string) {
    if (!this.conns.has(peerId)) return;
    this.conns.delete(peerId);
    if (this.isHost) { this.drop(peerId); this.broadcast({ t: 'bye', id: peerId }, true); }
    else { this.sys('A conexão com a sala foi encerrada.'); this.leave(true); }
  }
  private onPeerError(e: any) {
    if (e?.type === 'peer-unavailable') this.fail({ message: 'Sala não encontrada. Confira o código.' });
    else if (e?.type === 'network' || e?.type === 'server-error' || e?.type === 'socket-error') this.fail({ message: 'Sem conexão com o servidor online. Verifique sua internet.' });
    else if (this.status === 'connecting') this.fail(e);
  }
  private fail(e: any) {
    this.error = e?.message || String(e?.type || e || 'Erro de conexão');
    this.cleanup();
    this.status = 'error';
    events.emit('toast', this.error, 'error');
    this.emitState();
  }
  private cleanup() {
    for (const r of this.remotes.values()) r.dispose();
    this.remotes.clear();
    for (const c of this.conns.values()) { try { c.close(); } catch { /* ignore */ } }
    this.conns.clear();
    try { this.peer?.destroy(); } catch { /* ignore */ }
    this.peer = null;
  }
  leave(silent = false) {
    if (this.status === 'off') return;
    try { this.broadcast({ t: 'bye' }); } catch { /* ignore */ }
    this.cleanup();
    this.status = 'off'; this.code = ''; this.error = '';
    if (!silent) this.sys('Você saiu da sala.');
    this.emitState();
  }

  // ------------------------------------------------------------ messaging
  private send(m: Msg, except?: string) {
    for (const [pid, c] of this.conns) if (pid !== except && c.open) { try { c.send(m); } catch { /* ignore */ } }
  }
  /** Send a message of mine (or relay one as host). */
  broadcast(m: Omit<Msg, 'id'> & { id?: string }, raw = false) {
    if (!this.online) return;
    const msg = { ...m, id: raw && m.id ? m.id : this.myId } as Msg;
    this.send(msg);
  }
  private helloMsg(): Msg {
    const d = this.game.data, w = d.weapon();
    const gc = w?.enchant ? ELEMENT_COLORS[w.enchant] : w && w.rarity >= 2 ? parseInt(RARITY_COLORS[w.rarity].slice(1), 16) : -1;
    const look: NetLook = { ...getLook(d), wt: w?.type ?? 'katana', gc };
    return { t: 'hello', id: this.myId, name: d.name, level: d.level, look };
  }
  sendHello() { if (this.online) this.send(this.helloMsg()); }
  private ctxKey() {
    const g = this.game;
    return g.dungeon ? `d:${g.dungeon.def.id}:${g.dungeon.floor}` : 'world';
  }
  private onData(from: string, m: Msg) {
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (this.isHost) { if (m.id !== from) return; this.send(m, from); }
    if (m.id === this.myId) return;
    switch (m.t) {
      case 'hello': this.onHello(m); break;
      case 'st': { const r = this.remotes.get(m.id); if (r) r.setState(m as any); break; }
      case 'sw': this.onSwing(m); break;
      case 'sk': this.onSkill(m); break;
      case 'chat': this.addChat(this.remotes.get(m.id)?.name ?? '???', String(m.text ?? '').slice(0, 140), this.colorOf(m.id)); audio.play('ui', 0.5, 1.4); break;
      case 'emote': { const r = this.remotes.get(m.id); const e = EMOTES.find((x) => x[0] === m.e); if (r && e) r.emote(e[1]); break; }
      case 'bye': this.drop(m.id); break;
      case 'full': this.fail({ message: 'A sala está cheia.' }); break;
    }
  }
  private onHello(m: Msg) {
    const look = m.look as NetLook;
    let r = this.remotes.get(m.id);
    const name = String(m.name ?? 'Cavaleiro').slice(0, 16);
    if (!r) {
      r = new RemotePlayer(m.id, name, m.level | 0, look, this.game.engine.scene, this.game.vfx);
      this.remotes.set(m.id, r);
      this.sys(`${name} entrou na sala.`);
      audio.play('teleport', 0.5);
      this.game.data.count('coopSessions');
      this.emitState();
    } else {
      r.look = look; r.build();
      if (r.name !== name || r.level !== (m.level | 0)) r.setName(name, m.level | 0);
    }
  }
  private drop(id: string) {
    const r = this.remotes.get(id); if (!r) return;
    this.sys(`${r.name} saiu da sala.`);
    r.dispose(); this.remotes.delete(id);
    this.emitState();
  }
  private onSwing(m: Msg) {
    const r = this.remotes.get(m.id); if (!r || r.ctx !== this.ctxKey()) return;
    r.playSwing(m.sw as Swing, +m.dur || 0.15, !!m.heavy);
    // assist: the friend's blade strikes the enemies around them on this device
    const g = this.game; if (!g.started) return;
    const fwd = new THREE.Vector3(Math.sin(r.facing), 0, Math.cos(r.facing));
    const range = Math.min(6, +m.range || 2.6);
    const dmg = Math.max(1, Math.min(+m.dmg || 1, g.data.attack() * 6));
    for (const e of g.combat.enemiesOf('player')) {
      const dx = e.pos.x - r.pos.x, dz = e.pos.z - r.pos.z;
      const d = Math.hypot(dx, dz) - e.radius;
      if (d > range || Math.abs(e.pos.y - r.pos.y) > 3) continue;
      const ang = Math.abs(Math.atan2(dx * fwd.z - dz * fwd.x, dx * fwd.x + dz * fwd.z));
      if (!m.spin && (+m.arc || 2) < 6 && ang > (+m.arc || 2) / 2 + 0.3 && d > 0.6) continue;
      g.combat.applyHit(e, { dmg: dmg * (0.9 + Math.random() * 0.2), posture: +m.post || 10, knock: 1, dir: new THREE.Vector3(dx, 0, dz).normalize(), source: null, heavy: !!m.heavy, noHitstop: true });
    }
  }
  private onSkill(m: Msg) {
    const r = this.remotes.get(m.id); if (!r || r.ctx !== this.ctxKey()) return;
    const g = this.game;
    g.vfx.shockwave(r.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 4, 0x9fe8ff, 0.45);
    g.vfx.emit(r.pos.clone().add(new THREE.Vector3(0, 1, 0)), 25, 0x9fe8ff, { speed: 5, life: 0.6, size: 0.3 });
    if (r.pos.distanceTo(g.player.pos) < 40) audio.play('skill', 0.4);
    // skills land as a burst around the friend
    const power = Math.max(1, Math.min(+m.power || 1, g.data.attack() * 4));
    for (const e of g.combat.enemiesOf('player')) if (e.pos.distanceTo(r.pos) < 5 + e.radius) g.combat.applyHit(e, { dmg: power * 1.4, posture: 20, knock: 1.5, dir: e.pos.clone().sub(r.pos).setY(0).normalize(), source: null, skill: true, noHitstop: true });
  }

  // ------------------------------------------------------------ chat & emotes
  private colorOf(id: string) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return this.colors[Math.abs(h) % this.colors.length]; }
  private addChat(name: string, text: string, color: string) {
    this.chat.push({ name, text, color, time: performance.now() });
    if (this.chat.length > 60) this.chat.shift();
    events.emit('chat');
  }
  private sys(text: string) { this.addChat('', text, '#9fe8ff'); }
  sendChat(text: string) {
    text = text.trim().slice(0, 140); if (!text || !this.online) return;
    this.broadcast({ t: 'chat', text });
    this.addChat(this.game.data.name, text, '#ffffff');
  }
  sendEmote(id: string) {
    const e = EMOTES.find((x) => x[0] === id); if (!e) return;
    this.game.player.emote?.(e[1]);
    this.broadcast({ t: 'emote', e: id });
  }
  /** Teleport next to a friend who is out in the open world. */
  goTo(id: string) {
    const r = this.remotes.get(id); const g = this.game;
    if (!r) return;
    if (r.ctx !== 'world' || g.dungeon) { events.emit('toast', 'Vocês precisam estar no mundo aberto (fora de masmorras).', 'error'); return; }
    if (g.inCombat) { events.emit('toast', 'Não é possível viajar em combate.', 'error'); return; }
    const p = r.target.clone().add(new THREE.Vector3(2, 0, 2));
    p.y = g.terrain.getHeight(p.x, p.z) + 0.3;
    if (g.player.mounted) g.player.dismount();
    g.clearWorldEnemies();
    g.player.spawnAt(p);
    g.world.update(0, p, true);
    g.cam.target.copy(p);
    audio.play('teleport');
    void WAYPOINTS;
  }
  private emitState() { events.emit('onlineState'); }

  update(dt: number) {
    if (this.status === 'off') return;
    const g = this.game, p = g.player;
    if (this.online) {
      this.sendT -= dt;
      if (this.sendT <= 0) {
        this.sendT = 0.08;
        this.broadcast({ t: 'st', x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), f: +p.facing.toFixed(3), ls: p.netLs, hs: +Math.hypot(p.vel.x, p.vel.z).toFixed(2), ex: +p.netExtra.toFixed(2), ctx: this.ctxKey(), hp: +(p.hp / p.maxHp).toFixed(2) });
      }
    }
    const ctx = this.ctxKey();
    for (const r of this.remotes.values()) r.update(dt, g.mode !== 'title' && r.ctx === ctx && r.pos.distanceTo(p.pos) < 260);
  }
}
