import { settings } from '../core/Settings';

type Theme = { root: number; scale: number[]; prog: number[][]; tempo: number; pad: OscillatorType; lead: OscillatorType; bright: number };
const THEMES: Record<string, Theme> = {
  title: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], tempo: 64, pad: 'sawtooth', lead: 'triangle', bright: 1400 },
  vale: { root: 55, scale: [0, 2, 4, 7, 9], prog: [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14]], tempo: 84, pad: 'triangle', lead: 'sine', bright: 2200 },
  frost: { root: 52, scale: [0, 2, 3, 7, 8], prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [7, 10, 14]], tempo: 70, pad: 'sine', lead: 'triangle', bright: 3000 },
  desert: { root: 50, scale: [0, 1, 4, 5, 7, 8, 10], prog: [[0, 4, 7], [1, 5, 8], [0, 4, 7], [10, 13, 17]], tempo: 92, pad: 'sawtooth', lead: 'square', bright: 1600 },
  marsh: { root: 45, scale: [0, 1, 3, 6, 7, 10], prog: [[0, 3, 6], [1, 4, 8], [0, 3, 7], [6, 10, 13]], tempo: 60, pad: 'sawtooth', lead: 'sine', bright: 900 },
  ruins: { root: 57, scale: [0, 2, 4, 6, 7, 9, 11], prog: [[0, 4, 7], [2, 6, 9], [7, 11, 14], [4, 7, 11]], tempo: 76, pad: 'triangle', lead: 'sine', bright: 2600 },
  dungeon: { root: 45, scale: [0, 2, 3, 5, 7, 8], prog: [[0, 3, 7], [5, 8, 12], [3, 7, 10], [7, 11, 14]], tempo: 66, pad: 'sawtooth', lead: 'triangle', bright: 1000 },
  combat: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [7, 11, 14]], tempo: 138, pad: 'sawtooth', lead: 'square', bright: 2400 },
  boss: { root: 46, scale: [0, 1, 3, 5, 7, 8, 11], prog: [[0, 3, 7], [1, 5, 8], [8, 11, 15], [7, 11, 14]], tempo: 152, pad: 'sawtooth', lead: 'sawtooth', bright: 3000 },
  village: { root: 60, scale: [0, 2, 4, 5, 7, 9], prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], tempo: 96, pad: 'triangle', lead: 'triangle', bright: 2600 },
  victory: { root: 55, scale: [0, 2, 4, 7, 9], prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19]], tempo: 100, pad: 'triangle', lead: 'square', bright: 3000 },
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Procedural audio: synthesized SFX and a generative adaptive music engine. */
export class AudioSys {
  ctx: AudioContext | null = null;
  master!: GainNode; music!: GainNode; sfx!: GainNode; amb!: GainNode;
  noiseBuf!: AudioBuffer;
  theme = 'title'; nextTheme = 'title';
  step = 0; nextTime = 0; bar = 0;
  musicFilter!: BiquadFilterNode;
  ambSrc: AudioBufferSourceNode | null = null; ambFilter!: BiquadFilterNode; ambGain!: GainNode;
  rainGain!: GainNode;
  reverb!: ConvolverNode;
  started = false;
  intensity = 0;
  init() {
    if (this.ctx) return;
    try { this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain();
    this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 2000;
    this.music.connect(this.musicFilter); this.musicFilter.connect(comp);
    this.sfx.connect(comp); this.amb.connect(comp);
    // noise buffer
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // reverb impulse
    this.reverb = c.createConvolver();
    const ir = c.createBuffer(2, c.sampleRate * 2.5, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3); }
    this.reverb.buffer = ir;
    const rg = c.createGain(); rg.gain.value = 0.35; this.reverb.connect(rg); rg.connect(comp);
    // ambience: wind + rain noise
    this.ambFilter = c.createBiquadFilter(); this.ambFilter.type = 'bandpass'; this.ambFilter.frequency.value = 400; this.ambFilter.Q.value = 0.5;
    this.ambGain = c.createGain(); this.ambGain.gain.value = 0.05;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.connect(this.ambFilter); this.ambFilter.connect(this.ambGain); this.ambGain.connect(this.amb); src.start();
    const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500;
    this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
    const src2 = c.createBufferSource(); src2.buffer = this.noiseBuf; src2.loop = true; src2.playbackRate.value = 0.7; src2.connect(rf); rf.connect(this.rainGain); this.rainGain.connect(this.amb); src2.start();
    this.applyVolumes();
    this.nextTime = c.currentTime + 0.1;
    this.started = true;
  }
  resume() { this.ctx?.resume(); }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = settings.masterVol;
    this.music.gain.value = settings.musicVol * 0.32;
    this.sfx.gain.value = settings.sfxVol * 0.9;
    this.amb.gain.value = settings.sfxVol * 0.8;
  }
  setTheme(t: string) { if (THEMES[t]) this.nextTheme = t; }
  setAmbience(wind: number, rain: number) {
    if (!this.ctx) return;
    this.ambGain.gain.setTargetAtTime(0.03 + wind * 0.12, this.ctx.currentTime, 0.5);
    this.ambFilter.frequency.setTargetAtTime(300 + wind * 500, this.ctx.currentTime, 0.5);
    this.rainGain.gain.setTargetAtTime(rain * 0.12, this.ctx.currentTime, 0.5);
  }
  private env(g: GainNode, t: number, a: number, peak: number, dcy: number) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  }
  private tone(freq: number, type: OscillatorType, t: number, dur: number, vol: number, dest: AudioNode, glideTo?: number, rev = 0) {
    const c = this.ctx!; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    this.env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(dest); if (rev) { const rg = c.createGain(); rg.gain.value = rev; g.connect(rg); rg.connect(this.reverb); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(t: number, dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType = 'bandpass', q = 1, dest?: AudioNode, rev = 0) {
    const c = this.ctx!; const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); this.env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(dest ?? this.sfx);
    if (rev) { const rg = c.createGain(); rg.gain.value = rev; g.connect(rg); rg.connect(this.reverb); }
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  play(name: string, vol = 1, pitch = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const p = pitch * (0.94 + Math.random() * 0.12);
    switch (name) {
      case 'swing': this.noise(t, 0.18, 0.35 * vol, 600 * p, 3500 * p, 'bandpass', 1.4); break;
      case 'swingHeavy': this.noise(t, 0.32, 0.5 * vol, 250 * p, 1800 * p, 'bandpass', 1.2); this.tone(90 * p, 'sine', t, 0.25, 0.15 * vol, this.sfx, 50); break;
      case 'hit':
        this.noise(t, 0.12, 0.7 * vol, 2500 * p, 400, 'bandpass', 0.8);
        this.tone(140 * p, 'sine', t, 0.18, 0.5 * vol, this.sfx, 45);
        this.tone(900 * p, 'square', t, 0.04, 0.06 * vol, this.sfx, 300);
        break;
      case 'hitHeavy':
        this.noise(t, 0.3, 0.9 * vol, 1500 * p, 120, 'lowpass', 0.7, undefined, 0.3);
        this.tone(90 * p, 'sine', t, 0.35, 0.8 * vol, this.sfx, 30);
        this.tone(60 * p, 'triangle', t, 0.4, 0.4 * vol, this.sfx, 25);
        break;
      case 'crit': this.play('hitHeavy', vol); this.tone(1800, 'triangle', t, 0.3, 0.15 * vol, this.sfx, 2400, 0.5); break;
      case 'block': this.tone(820 * p, 'square', t, 0.15, 0.12 * vol, this.sfx, 600); this.tone(1230 * p, 'triangle', t, 0.25, 0.12 * vol, this.sfx, 0, 0.3); this.noise(t, 0.08, 0.4 * vol, 4000, 1500); break;
      case 'parry':
        for (const f of [1320, 1980, 2640]) this.tone(f * p, 'triangle', t, 0.7, 0.12 * vol, this.sfx, 0, 0.8);
        this.noise(t, 0.12, 0.6 * vol, 6000, 2000, 'highpass', 0.7);
        this.tone(110, 'sine', t, 0.3, 0.4 * vol, this.sfx, 55);
        break;
      case 'dodge': this.noise(t, 0.25, 0.25 * vol, 300, 1200, 'bandpass', 0.9); break;
      case 'perfect': this.tone(400, 'sine', t, 0.6, 0.25 * vol, this.sfx, 1600, 0.6); this.noise(t, 0.5, 0.2 * vol, 200, 3000, 'bandpass', 2); break;
      case 'step': this.noise(t, 0.06, 0.08 * vol, 900 * p, 300, 'lowpass', 1); break;
      case 'jump': this.noise(t, 0.12, 0.15 * vol, 400, 900, 'bandpass', 1); break;
      case 'land': this.noise(t, 0.12, 0.25 * vol, 500, 120, 'lowpass', 1); break;
      case 'splash': this.noise(t, 0.4, 0.3 * vol, 2500, 400, 'bandpass', 0.6); break;
      case 'slam': this.noise(t, 0.6, 1 * vol, 800, 40, 'lowpass', 0.8, undefined, 0.4); this.tone(55, 'sine', t, 0.6, 0.9 * vol, this.sfx, 25); break;
      case 'charge': this.tone(200 * p, 'sawtooth', t, 0.35, 0.06 * vol, this.sfx, 600 * p, 0.3); break;
      case 'wave': this.noise(t, 0.5, 0.5 * vol, 300, 4000, 'bandpass', 2, undefined, 0.3); this.tone(300, 'triangle', t, 0.4, 0.15 * vol, this.sfx, 900); break;
      case 'skill': this.tone(300 * p, 'sawtooth', t, 0.5, 0.12 * vol, this.sfx, 1200, 0.6); this.noise(t, 0.5, 0.4 * vol, 500, 5000, 'bandpass', 1.5, undefined, 0.4); break;
      case 'ult': for (let i = 0; i < 5; i++) this.tone(mtof(60 + [0, 4, 7, 12, 16][i]), 'sawtooth', t + i * 0.05, 1.2, 0.1 * vol, this.sfx, 0, 0.7); this.play('slam', vol * 0.6); break;
      case 'hurt': this.noise(t, 0.2, 0.5 * vol, 1200, 300, 'bandpass', 1); this.tone(220, 'square', t, 0.12, 0.08 * vol, this.sfx, 110); break;
      case 'enemyDie': this.noise(t, 0.5, 0.4 * vol, 2000, 200, 'bandpass', 1, undefined, 0.4); for (const f of [880, 660, 440]) this.tone(f * p, 'triangle', t, 0.4, 0.05 * vol, this.sfx, f * 0.5, 0.5); break;
      case 'break': this.tone(160, 'square', t, 0.4, 0.2 * vol, this.sfx, 60); this.noise(t, 0.4, 0.7 * vol, 3000, 200, 'bandpass', 0.6, undefined, 0.5); for (const f of [1500, 2250]) this.tone(f, 'triangle', t, 0.5, 0.08 * vol, this.sfx, 0, 0.5); break;
      case 'chest': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(mtof(72 + n), 'triangle', t + i * 0.07, 0.5, 0.12 * vol, this.sfx, 0, 0.5)); break;
      case 'pickup': this.tone(mtof(84), 'sine', t, 0.15, 0.12 * vol, this.sfx, 0, 0.3); this.tone(mtof(91), 'sine', t + 0.06, 0.2, 0.1 * vol, this.sfx, 0, 0.3); break;
      case 'levelup': [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => this.tone(mtof(67 + n), 'square', t + i * 0.08, 0.35, 0.07 * vol, this.sfx, 0, 0.5)); break;
      case 'quest': [0, 7, 12, 16].forEach((n, i) => this.tone(mtof(64 + n), 'triangle', t + i * 0.12, 0.6, 0.12 * vol, this.sfx, 0, 0.6)); break;
      case 'ui': this.tone(mtof(79), 'sine', t, 0.06, 0.06 * vol, this.sfx); break;
      case 'uiOpen': this.tone(mtof(72), 'triangle', t, 0.12, 0.07 * vol, this.sfx, mtof(79)); break;
      case 'error': this.tone(180, 'square', t, 0.15, 0.06 * vol, this.sfx, 120); break;
      case 'coin': this.tone(mtof(88), 'square', t, 0.08, 0.05 * vol, this.sfx); this.tone(mtof(93), 'square', t + 0.07, 0.15, 0.05 * vol, this.sfx); break;
      case 'roar': this.noise(t, 1.6, 1 * vol, 300, 80, 'lowpass', 2, undefined, 0.6); this.tone(70, 'sawtooth', t, 1.4, 0.3 * vol, this.sfx, 40, 0.5); this.tone(105, 'sawtooth', t, 1.2, 0.2 * vol, this.sfx, 55, 0.5); break;
      case 'thunder': this.noise(t, 2.5, 0.9 * vol, 400, 30, 'lowpass', 0.5, this.amb, 0.6); break;
      case 'teleport': this.tone(200, 'sine', t, 0.8, 0.2 * vol, this.sfx, 1600, 0.7); this.noise(t, 0.8, 0.3 * vol, 3000, 200, 'bandpass', 3, undefined, 0.5); break;
      case 'trap': this.noise(t, 0.2, 0.5 * vol, 3000, 800, 'highpass', 1); this.tone(400, 'square', t, 0.1, 0.06 * vol, this.sfx, 200); break;
      case 'fire': this.noise(t, 0.6, 0.5 * vol, 800, 300, 'lowpass', 0.5); break;
      case 'magic': this.tone(600 * p, 'sine', t, 0.4, 0.12 * vol, this.sfx, 1200 * p, 0.5); this.tone(900 * p, 'triangle', t, 0.3, 0.06 * vol, this.sfx, 1800 * p, 0.5); break;
      case 'puzzle': [0, 3, 7, 10, 14].forEach((n, i) => this.tone(mtof(70 + n), 'sine', t + i * 0.1, 0.8, 0.1 * vol, this.sfx, 0, 0.8)); break;
      case 'door': this.noise(t, 1.2, 0.5 * vol, 200, 60, 'lowpass', 1, undefined, 0.5); break;
      case 'bird': { const b = 2000 + Math.random() * 1500; for (let i = 0; i < 3; i++) this.tone(b, 'sine', t + i * 0.12, 0.08, 0.03 * vol, this.amb, b * 1.3); break; }
    }
  }
  /** Music scheduler: call each frame. */
  update(combat: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    this.intensity += (combat - this.intensity) * 0.02;
    while (this.nextTime < c.currentTime + 0.2) {
      if (this.step % 16 === 0 && this.nextTheme !== this.theme) { this.theme = this.nextTheme; this.step = 0; }
      const th = THEMES[this.theme];
      const spb = 60 / th.tempo / 4; // 16th note
      this.scheduleStep(th, this.step, this.nextTime, spb);
      this.nextTime += spb;
      this.step++;
    }
    this.musicFilter.frequency.setTargetAtTime(THEMES[this.theme].bright, c.currentTime, 1);
  }
  private scheduleStep(th: Theme, step: number, t: number, spb: number) {
    const bar = Math.floor(step / 16) % th.prog.length;
    const chord = th.prog[bar];
    const s16 = step % 16;
    const m = this.music;
    const fight = this.theme === 'combat' || this.theme === 'boss';
    // pad on bar start
    if (s16 === 0) {
      for (const n of chord) {
        const f = mtof(th.root + n);
        const c = this.ctx!; const o = c.createOscillator(); const o2 = c.createOscillator(); const g = c.createGain();
        o.type = th.pad; o2.type = th.pad; o.frequency.value = f; o2.frequency.value = f * 1.006;
        const dur = spb * 16;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.05);
        o.connect(g); o2.connect(g); g.connect(m); const rg = c.createGain(); rg.gain.value = 0.5; g.connect(rg); rg.connect(this.reverb);
        o.start(t); o2.start(t); o.stop(t + dur * 1.1); o2.stop(t + dur * 1.1);
      }
      // bass
      this.tone(mtof(th.root - 12 + chord[0]), 'triangle', t, spb * (fight ? 3 : 7), 0.22, m);
    }
    if (fight && (s16 === 8 || s16 % 4 === 0)) this.tone(mtof(th.root - 12 + chord[0]), 'sawtooth', t, spb * 1.5, 0.08, m);
    // arpeggio / melody
    const rnd = Math.sin(step * 12.9898 + bar * 78.233) * 43758.5453; const r = rnd - Math.floor(rnd);
    const arpEvery = fight ? 1 : 2;
    if (s16 % arpEvery === 0) {
      const n = chord[(s16 / arpEvery) % chord.length] + 12 + (r > 0.7 ? 12 : 0);
      if (fight || r > 0.25) this.tone(mtof(th.root + n), th.lead, t, spb * 1.8, fight ? 0.035 : 0.05, m, undefined, 0.5);
    }
    if (!fight && s16 % 4 === 2 && r > 0.55) {
      const deg = th.scale[Math.floor(r * 97) % th.scale.length];
      this.tone(mtof(th.root + 24 + deg), 'sine', t, spb * 6, 0.045, m, undefined, 0.8);
    }
    // percussion
    if (fight || this.theme === 'desert' || this.theme === 'village') {
      if (s16 % 4 === 0) { this.tone(110, 'sine', t, 0.18, fight ? 0.5 : 0.25, m, 40); }
      if (s16 % 8 === 4) this.noise(t, 0.12, fight ? 0.25 : 0.12, 3000, 1200, 'bandpass', 0.8, m);
      if (fight && s16 % 2 === 1) this.noise(t, 0.04, 0.06, 8000, 6000, 'highpass', 1, m);
      if (this.theme === 'boss' && s16 % 16 === 14) this.noise(t, 0.3, 0.3, 2000, 200, 'bandpass', 0.5, m, 0.4);
    }
  }
}
export const audio = new AudioSys();
