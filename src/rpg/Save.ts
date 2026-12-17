import { PlayerData } from './PlayerData';

const KEY = 'aetherfall_save_v1';
const BACKUP = 'aetherfall_save_v1_backup';
export interface SaveMeta { name: string; level: number; chapter: number; playtime: number; date: number }

export const Save = {
  exists() { try { return !!localStorage.getItem(KEY) || !!localStorage.getItem(BACKUP); } catch { return false; } },
  meta(): SaveMeta | null {
    const d = this.load(); if (!d) return null;
    return { name: d.name, level: d.level, chapter: d.chapter, playtime: d.playtime, date: (d.flags.savedAt as number) || 0 };
  },
  write(d: PlayerData) {
    try {
      d.flags.savedAt = Date.now();
      const s = JSON.stringify(d.toJSON());
      const prev = localStorage.getItem(KEY);
      if (prev) localStorage.setItem(BACKUP, prev);
      localStorage.setItem(KEY, s);
      return true;
    } catch (e) { console.warn('save failed', e); return false; }
  },
  parse(s: string | null): PlayerData | null {
    if (!s) return null;
    try { const o = JSON.parse(s); if (!o || typeof o.level !== 'number' || !Array.isArray(o.gear)) return null; return PlayerData.fromJSON(o); } catch { return null; }
  },
  load(): PlayerData | null {
    try { return this.parse(localStorage.getItem(KEY)) ?? this.parse(localStorage.getItem(BACKUP)); } catch { return null; }
  },
  clear() { try { localStorage.removeItem(KEY); localStorage.removeItem(BACKUP); } catch { /* ignore */ } },
  exportString(d: PlayerData) { return btoa(unescape(encodeURIComponent(JSON.stringify(d.toJSON())))); },
  importString(s: string): PlayerData | null {
    try { return this.parse(decodeURIComponent(escape(atob(s.trim())))); } catch { return null; }
  },
};
