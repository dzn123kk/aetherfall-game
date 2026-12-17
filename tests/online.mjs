// Online co-op test: needs a PeerJS server on 127.0.0.1:9000 (node_modules/peer). Two pages join one room.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join, extname } from 'path';
const root = new URL('../dist/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => { let p = join(root, req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; if (!existsSync(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p)); }).listen(4793);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
async function open(name) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  await page.goto('http://localhost:4793/?peer=127.0.0.1:9000');
  await page.waitForFunction(() => window.__game && window.__game.mode === 'title', null, { timeout: 180000 });
  await page.evaluate((n) => { localStorage.clear(); const g = window.__game; g.startGame(null, n); }, name);
  await page.waitForTimeout(500);
  await page.evaluate(() => { const u = window.__game.ui; let i = 0; while (u.dlgOpen && i++ < 100) { u.dlgChars = 1e9; u.advance(); } });
  return page;
}
const A = await open('Anfitriao');
const B = await open('Convidado');
const res = {};
await A.evaluate(() => window.__game.online.host());
await A.waitForFunction(() => window.__game.online.status === 'online', null, { timeout: 30000 });
res.code = await A.evaluate(() => window.__game.online.code);
await B.evaluate((c) => window.__game.online.join(c), res.code);
await B.waitForFunction(() => window.__game.online.online && window.__game.online.remotes.size === 1, null, { timeout: 30000 });
await A.waitForFunction(() => window.__game.online.remotes.size === 1, null, { timeout: 30000 });
res.namesSeenByA = await A.evaluate(() => [...window.__game.online.remotes.values()].map((r) => r.name));
res.namesSeenByB = await B.evaluate(() => [...window.__game.online.remotes.values()].map((r) => r.name));
// move B and check A sees it
await B.evaluate(() => { const g = window.__game; g.player.pos.x += 6; });
await A.waitForTimeout(2500);
res.posSync = await A.evaluate(() => { const r = [...window.__game.online.remotes.values()][0]; return { remote: [r.target.x.toFixed(1), r.target.z.toFixed(1)], visible: r.rig.root.visible }; });
res.posB = await B.evaluate(() => [window.__game.player.pos.x.toFixed(1), window.__game.player.pos.z.toFixed(1)]);
// chat & emote
await B.evaluate(() => { window.__game.online.sendChat('ola do convidado'); window.__game.online.sendEmote('wave'); });
await A.waitForTimeout(1500);
res.chatA = await A.evaluate(() => window.__game.online.chat.map((c) => (c.name ? c.name + ': ' : '') + c.text));
res.emoteA = await A.evaluate(() => !![...window.__game.online.remotes.values()][0].emoteSp);
// assist: spawn an enemy on A next to B's avatar, then B swings
await A.evaluate(() => { const g = window.__game; const r = [...g.online.remotes.values()][0]; const THREE = g.player.pos.constructor; const p = new THREE(r.target.x + Math.sin(r.facing) * 1.5, 0, r.target.z + Math.cos(r.facing) * 1.5); window.__tE = g.spawnEnemy('bandit', p, 1); window.__tHp = window.__tE.hp; });
await B.evaluate(() => { const g = window.__game; g.online.broadcast({ t: 'sw', sw: { a0: 1.9, a1: -1.6, tilt: 0.2, h: 1.2, hand: 'R' }, dur: 0.15, heavy: true, dmg: 40, post: 20, range: 3, arc: 6.3, spin: true }); });
await A.waitForTimeout(1500);
res.assist = await A.evaluate(() => ({ before: window.__tHp, after: Math.round(window.__tE.hp), dead: window.__tE.dead }));
// B leaves
await B.evaluate(() => window.__game.online.leave());
await A.waitForTimeout(2000);
res.afterLeave = await A.evaluate(() => window.__game.online.remotes.size);
await A.screenshot({ path: new URL('./shots/online_A.png', import.meta.url).pathname });
console.log(JSON.stringify(res, null, 1));
console.log('errors', errs.length, errs.slice(0, 5));
await browser.close(); server.close();
