import './style.css';
import { Game } from './game/Game';
import { UI } from './ui/UI';
import { audio } from './audio/Audio';

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

async function boot() {
  const app = document.getElementById('app')!;
  if (!webglOk()) { app.innerHTML = '<div class="fatal">Seu navegador não suporta WebGL. Use o Google Chrome atualizado com aceleração de hardware ativada.</div>'; return; }
  const game = new Game(app);
  const ui = new UI(game);
  game.ui = ui;
  (window as any).__game = game;
  ui.loading(0, 'Iniciando...');
  let last = performance.now();
  const loop = (now: number) => {
    const dt = (now - last) / 1000; last = now;
    try { game.frame(dt); } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  };
  await game.init((p, t) => ui.loading(p, t));
  ui.hideLoading();
  ui.titleVisible(true);
  requestAnimationFrame(loop);
  const unlock = () => { audio.init(); audio.resume(); if (!game.started) audio.setTheme('title'); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}
boot().catch((e) => {
  console.error(e);
  const el = document.createElement('div'); el.className = 'fatal'; el.textContent = 'Erro ao iniciar AETHERFALL: ' + (e?.message ?? e); document.body.append(el);
});
