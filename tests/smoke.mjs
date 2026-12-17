// Smoke test: serves dist/, boots the game in headless Chromium, plays scripted actions and reports console errors.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'http';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { join, extname } from 'path';

const root = new URL('../dist/', import.meta.url).pathname;
const out = process.env.SHOTS || new URL('../tests/shots/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  let p = join(root, decodeURIComponent(req.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  if (!existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(4789);

const errors = [];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + e.stack));
const t0 = Date.now();
await page.goto('http://localhost:4789/');
await page.waitForFunction(() => window.__game && window.__game.mode === 'title', null, { timeout: 180000 });
console.log('boot ms', Date.now() - t0);
await page.waitForTimeout(1500);
await page.screenshot({ path: out + '01_title.png' });
const steps = process.argv.slice(2);
const ev = (fn, arg) => page.evaluate(fn, arg);
await ev(() => { localStorage.clear(); const ui = window.__game.ui; ui.renderTitle(); });
await page.getByText('Novo Jogo').click();
await page.locator('input.name').fill('Teste');
await page.getByText('Começar a jornada').click();
await page.waitForTimeout(2500);
await page.screenshot({ path: out + '02_intro.png' });
// skip intro dialogue
for (let i = 0; i < 12; i++) { await page.keyboard.press('KeyF'); await page.waitForTimeout(120); }
await page.waitForTimeout(800);
await page.screenshot({ path: out + '03_world.png' });
const st = await ev(() => { const g = window.__game; return { mode: g.mode, pos: g.player.pos.toArray().map(Math.round), quests: g.quests.active().map((a) => a.q.id + ':' + a.st.stage), hp: g.player.hp, cut: g.player.cutscene, blocking: g.uiBlocking() }; });
console.log('state', JSON.stringify(st));
// walk forward & attack
await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(250); }
await page.screenshot({ path: out + '04_attack.png' });
// spawn enemies next to player and fight
await ev(() => { const g = window.__game; const p = g.player.pos; for (let i = 0; i < 3; i++) { const e = g.spawnEnemy(['bandit', 'thornling', 'vale_wolf'][i], p.clone().add({ x: 4 + i * 2, y: 0, z: 3 }), 2); e.state = 'chase'; } });
for (let i = 0; i < 20; i++) { await page.keyboard.press(i % 5 === 4 ? 'KeyK' : 'KeyJ'); await page.waitForTimeout(160); if (i === 8) await page.screenshot({ path: out + '05_combat.png' }); }
await page.keyboard.press('KeyE'); await page.waitForTimeout(600);
await page.screenshot({ path: out + '06_skill.png' });
// menus
for (const [k, n] of [['KeyI', 'inv'], ['KeyC', 'char'], ['KeyN', 'skills'], ['KeyO', 'journal'], ['KeyM', 'map']]) { await page.keyboard.press(k); await page.waitForTimeout(300); await page.screenshot({ path: out + `07_menu_${n}.png` }); await page.keyboard.press(k); await page.waitForTimeout(150); }
// teleport around, regions
await ev(() => { const g = window.__game; g.data.waypoints = ['wp_frost', 'wp_qadira', 'wp_gloom', 'wp_sky', 'wp_elder']; g.clearWorldEnemies(); });
const wps = await ev(() => window.__game.data.waypoints);
for (const w of wps) { await ev((id) => { const g = window.__game; g.data.waypoints.includes(id) && g.teleport(id); }, w); await page.waitForTimeout(2500); await page.screenshot({ path: out + `08_wp_${w}.png` }); }
// dungeon
await ev(() => window.__game.enterDungeon('temple'));
await page.waitForTimeout(2000);
await page.screenshot({ path: out + '09_dungeon.png' });
await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
await page.screenshot({ path: out + '10_dungeon_walk.png' });
// boss
await ev(() => { const g = window.__game; g.spawnBoss('grovewarden', g.player.pos.clone().add({ x: 0, y: 0, z: 8 }), false); });
await page.waitForTimeout(4500);
await page.screenshot({ path: out + '11_boss.png' });
for (let i = 0; i < 10; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(200); }
await page.screenshot({ path: out + '12_boss_fight.png' });
await ev(() => window.__game.exitDungeon(true));
await page.waitForTimeout(1500);
await ev(() => { const g = window.__game; g.sky.time = 22; });
await page.waitForTimeout(1500);
await page.screenshot({ path: out + '13_night.png' });
const fin = await ev(() => { const g = window.__game; return { mode: g.mode, hp: Math.round(g.player.hp), lvl: g.data.level, kills: g.data.counters.kills, draws: g.engine.renderer.info.render.calls, tris: g.engine.renderer.info.render.triangles }; });
console.log('final', JSON.stringify(fin));
console.log('errors', errors.length);
for (const e of errors.slice(0, 20)) console.log(' -', e.slice(0, 600));
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
