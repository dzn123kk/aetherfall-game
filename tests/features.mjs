// Tests for arena, wardrobe/skins, execution, style meter and the landscape guard.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join, extname } from 'path';
const root = new URL('../dist/', import.meta.url).pathname;
const shots = new URL('./shots/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => { let p = join(root, req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; if (!existsSync(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p)); }).listen(4794);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto('http://localhost:4794/');
await page.waitForFunction(() => window.__game && window.__game.mode === 'title', null, { timeout: 180000 });
const flush = () => page.evaluate(() => { const u = window.__game.ui; let i = 0; while (u.dlgOpen && i++ < 100) { u.dlgChars = 1e9; u.advance(); } });
await page.evaluate(() => { localStorage.clear(); window.__game.startGame(null, 'Teste'); });
await page.waitForTimeout(2500); await flush(); await page.evaluate(() => { window.__game.player.cutscene = false; });
const R = {};
// wardrobe: unlock + equip outfit, check rig rebuilt
R.wardrobe = await page.evaluate(() => {
  const g = window.__game; const before = g.player.rig.root.uuid;
  g.data.bossKills.morwen = 1; g.data.flags.arenaTokens = 100;
  g.data.flags.look = { outfit: 'lamento', hairStyle: 'long', hair: 0xff80b0, trail: 'crimson', aura: 'shadow' };
  g.data.flags.ownedCos = ['t_crimson'];
  window.__ev = null; g.player.applyLook();
  return { rebuilt: g.player.rig.root.uuid !== before, inScene: !!g.player.rig.root.parent, weaponAttached: !!g.player.weaponMesh.group.parent };
});
await page.evaluate(() => { window.__game.teleport && (window.__game.data.waypoints.push('wp_elder'), window.__game.teleport('wp_elder')); });
await page.waitForTimeout(1500);
await page.evaluate(() => window.__game.ui.menus.show('look'));
await page.waitForTimeout(1500);
R.previewing = await page.evaluate(() => window.__game.ui.previewing());
await page.screenshot({ path: shots + 'wardrobe.png' });
R.buy = await page.evaluate(() => { const b = [...document.querySelectorAll('.wcard button')].find((x) => x.textContent.includes('Fichas')); if (!b) return 'no-buy-button'; const t0 = window.__game.data.flags.arenaTokens; b.click(); return t0 - window.__game.data.flags.arenaTokens; });
await page.evaluate(() => window.__game.ui.menus.close());
// style meter
R.style = await page.evaluate(() => { const s = window.__game.style; for (let i = 0; i < 30; i++) s.hit('k' + (i % 5), i % 4 === 0, i % 3 === 0); s.add(14, 'parry'); s.add(16, 'pdodge'); return { rank: s.rank, combo: s.combo, dmg: s.dmgMul() }; });
// execution on a posture-broken enemy
await flush(); await page.evaluate(() => { window.__game.player.cutscene = false; });
R.exec = await page.evaluate(() => {
  const g = window.__game; const p = g.player; const V = p.pos.constructor;
  const e = g.spawnEnemy('bandit', new V(p.pos.x + Math.sin(p.facing) * 2, 0, p.pos.z + Math.cos(p.facing) * 2), 3);
  e.breakPosture(); window.__ex = e;
  return { canExec: !!p.executeTarget(), hp0: Math.round(e.hp) };
});
await page.evaluate(() => { const g = window.__game; g.player['heavyPress'](); });
await page.waitForFunction(() => window.__ex.dead, null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(500);
R.execAfter = await page.evaluate(() => ({ dead: window.__ex.dead, hp: Math.round(window.__ex.hp), count: window.__game.data.counters.executions }));
// arena
await page.evaluate(() => window.__game.dialogueAction('arena'));
await page.waitForTimeout(2500);
R.arenaEnter = await page.evaluate(() => ({ mode: window.__game.mode, id: window.__game.dungeon?.def.id }));
await page.evaluate(() => { const g = window.__game; const r = g.dungeon.rooms[1]; g.player.spawnAt(new (g.player.pos.constructor)(r.cx, 0, r.cz)); });
await page.waitForFunction(() => (window.__game.dungeon.arena?.wave ?? 0) >= 1 && window.__game.enemies.length > 0, null, { timeout: 120000 }).catch(() => {});
R.wave1 = await page.evaluate(() => ({ wave: window.__game.dungeon.arena?.wave, enemies: window.__game.enemies.filter((e) => !e.dead).length }));
await page.screenshot({ path: shots + 'arena.png' });
await page.evaluate(() => { for (const e of window.__game.enemies) { e.hp = 0; e.dead = true; } });
await page.waitForFunction(() => (window.__game.dungeon.arena?.wave ?? 0) >= 2, null, { timeout: 180000 }).catch(() => {});
R.wave2 = await page.evaluate(() => ({ wave: window.__game.dungeon.arena?.wave, tokens: window.__game.data.flags.arenaTokens, best: window.__game.data.flags.arenaBest }));
// die in arena -> back to world with summary
await page.evaluate(() => { const g = window.__game; g.respawn(); });
await page.waitForTimeout(1500);
R.afterDeath = await page.evaluate(() => ({ mode: window.__game.mode, dungeon: !!window.__game.dungeon }));
// landscape guard on a portrait touch device
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const ph = await ctx.newPage();
await ph.goto('http://localhost:4794/');
await ph.waitForTimeout(4000);
R.portraitGuard = await ph.evaluate(() => document.querySelector('.rotate')?.classList.contains('show'));
await ph.screenshot({ path: shots + 'portrait.png' });
await ph.setViewportSize({ width: 844, height: 390 });
await ph.waitForTimeout(800);
R.landscapeGuard = await ph.evaluate(() => document.querySelector('.rotate')?.classList.contains('show'));
console.log(JSON.stringify(R, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close(); server.close();
