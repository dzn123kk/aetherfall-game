import { events } from '../core/Events';
import { audio } from '../audio/Audio';

/** Style ranks: varied, uninterrupted combat climbs the ladder and boosts damage and rewards. */
export const RANKS = [
  { l: 'D', n: 'Desperto', c: '#9aa8b8', at: 8 },
  { l: 'C', n: 'Cortante', c: '#7ad0ff', at: 22 },
  { l: 'B', n: 'Bravo', c: '#6aff9a', at: 42 },
  { l: 'A', n: 'Aterrador', c: '#ffe060', at: 68 },
  { l: 'S', n: 'Soberano', c: '#ff9a3a', at: 100 },
  { l: 'SS', n: 'Sublime', c: '#ff4a6a', at: 140 },
  { l: 'SSS', n: 'Lenda do Éter', c: '#e07aff', at: 190 },
];
const DMG = [1, 1.03, 1.06, 1.1, 1.15, 1.2, 1.26, 1.32];

export class StyleMeter {
  points = 0; rank = -1; combo = 0; comboT = 0; best = 0; bestCombo = 0;
  private recent: string[] = [];
  /** Register an action. kind describes the move so repetition is penalized and variety rewarded. */
  add(base: number, kind: string) {
    const rep = this.recent.filter((k) => k === kind).length;
    const mul = rep === 0 ? 1.5 : rep >= 3 ? 0.4 : 1;
    this.recent.push(kind); if (this.recent.length > 5) this.recent.shift();
    this.points = Math.min(240, this.points + base * mul);
    this.comboT = 3.2;
    this.refresh();
  }
  hit(kind: string, crit: boolean, heavy: boolean) {
    this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.add((heavy ? 4.5 : 3) + (crit ? 2 : 0), kind);
  }
  hurt() {
    if (this.points <= 0) return;
    this.points *= 0.4; this.combo = 0;
    this.refresh(true);
  }
  reset() { this.points = 0; this.combo = 0; this.comboT = 0; this.recent = []; this.refresh(true); }
  update(dt: number, inCombat: boolean) {
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (this.points > 0) {
      const decay = (this.comboT > 0 ? 2.5 : 9) + Math.max(0, this.rank) * 2.2 + (inCombat ? 0 : 20);
      this.points = Math.max(0, this.points - decay * dt);
      this.refresh();
    }
  }
  private refresh(silent = false) {
    let r = -1;
    for (let i = 0; i < RANKS.length; i++) if (this.points >= RANKS[i].at) r = i;
    if (r !== this.rank) {
      const up = r > this.rank;
      this.rank = r;
      this.best = Math.max(this.best, r);
      if (up && !silent && r >= 0) { audio.play('ui', 0.5 + r * 0.06, 1 + r * 0.12); if (r >= 4) audio.play('perfect', 0.35); }
      events.emit('styleRank', r, up);
    }
  }
  /** 0..1 progress inside the current rank. */
  progress() {
    const cur = this.rank >= 0 ? RANKS[this.rank].at : 0;
    const next = RANKS[this.rank + 1]?.at ?? 240;
    return Math.max(0, Math.min(1, (this.points - cur) / (next - cur)));
  }
  dmgMul() { return DMG[this.rank + 1]; }
  rewardMul() { return 1 + Math.max(0, this.rank + 1) * 0.08; }
}
