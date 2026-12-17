export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface SettingsData {
  quality: Quality;
  shadows: boolean;
  shadowRes: number;
  bloom: boolean;
  renderScale: number;
  viewDistance: number; // chunks radius
  grassDensity: number; // 0..1
  showFps: boolean;
  postFx: boolean;
  masterVol: number; musicVol: number; sfxVol: number;
  sensitivity: number; invertY: boolean;
  cameraShake: number;
  touchButtonScale: number;
  forceTouch: boolean;
  bindings: Record<string, string[]>;
  lang: 'pt';
}
export const DEFAULT_BINDINGS: Record<string, string[]> = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], dodge: ['ShiftLeft'], walk: ['ControlLeft'],
  light: ['Mouse0', 'KeyJ'], heavy: ['Mouse2', 'KeyK'], block: ['KeyQ', 'KeyL'],
  skill1: ['KeyE'], skill2: ['KeyR'], skill3: ['KeyT'],
  lock: ['Tab', 'Mouse1'], interact: ['KeyF'], mount: ['KeyZ'], potion: ['Digit1'], food: ['Digit2'],
  map: ['KeyM'], inventory: ['KeyI', 'KeyB'], skills: ['KeyN'], journal: ['KeyO'], character: ['KeyC'], menu: ['Escape', 'KeyP'],
};
export const ACTION_LABELS: Record<string, string> = {
  forward: 'Mover para frente', back: 'Mover para trás', left: 'Mover à esquerda', right: 'Mover à direita',
  jump: 'Pular / Nadar para cima', dodge: 'Esquivar / Correr (segurar)', walk: 'Andar devagar',
  light: 'Ataque leve', heavy: 'Ataque pesado (segure p/ carregar)', block: 'Bloquear / Aparar (parry)',
  skill1: 'Habilidade 1', skill2: 'Habilidade 2', skill3: 'Habilidade suprema',
  lock: 'Travar mira / trocar alvo', interact: 'Interagir', mount: 'Invocar / descer da montaria', potion: 'Usar poção', food: 'Usar comida',
  map: 'Mapa-múndi', inventory: 'Inventário', skills: 'Árvore de habilidades', journal: 'Diário de missões', character: 'Personagem', menu: 'Menu / Pausa',
};
const PRESETS: Record<Quality, Partial<SettingsData>> = {
  low: { shadows: false, shadowRes: 1024, bloom: false, renderScale: 0.7, viewDistance: 3, grassDensity: 0.25, postFx: false },
  medium: { shadows: true, shadowRes: 1024, bloom: true, renderScale: 0.85, viewDistance: 4, grassDensity: 0.5, postFx: true },
  high: { shadows: true, shadowRes: 2048, bloom: true, renderScale: 1, viewDistance: 5, grassDensity: 0.8, postFx: true },
  ultra: { shadows: true, shadowRes: 4096, bloom: true, renderScale: 1, viewDistance: 7, grassDensity: 1, postFx: true },
};
const KEY = 'aetherfall_settings_v1';
export const isTouchDevice = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;
function defaults(): SettingsData {
  const touch = isTouchDevice();
  const q: Quality = touch ? 'low' : 'high';
  return {
    quality: q, ...(PRESETS[q] as any),
    showFps: false, masterVol: 0.8, musicVol: 0.6, sfxVol: 0.9, sensitivity: 1, invertY: false, cameraShake: 1,
    touchButtonScale: 1, forceTouch: false, bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)), lang: 'pt',
  } as SettingsData;
}
export const settings: SettingsData = (() => {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      Object.assign(d, s);
      d.bindings = { ...JSON.parse(JSON.stringify(DEFAULT_BINDINGS)), ...(s.bindings || {}) };
    }
  } catch { /* corrupted settings -> defaults */ }
  return d;
})();
export function applyPreset(q: Quality) { Object.assign(settings, PRESETS[q]); settings.quality = q; saveSettings(); }
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage full */ } }
export function resetBindings() { settings.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS)); saveSettings(); }
export function keyLabel(code: string) {
  if (code.startsWith('Mouse')) return ['Botão Esq.', 'Botão Meio', 'Botão Dir.', 'Mouse 4', 'Mouse 5'][+code.slice(5)] || code;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const m: Record<string, string> = { ShiftLeft: 'Shift', ShiftRight: 'Shift Dir.', ControlLeft: 'Ctrl', Space: 'Espaço', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', AltLeft: 'Alt' };
  return m[code] || code;
}
