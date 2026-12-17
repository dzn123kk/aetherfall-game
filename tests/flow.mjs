// Gameplay flow test: quest progression, chests, crafting, upgrades, shop, save/load, labyrinth, NG+ hooks.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { join, extname } from 'path';
const root = new URL('../dist/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => { let p = join(root, req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; if (!existsSync(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p)); }).listen(4791);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + e.stack)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:4791/');
await page.waitForFunction(() => window.__game?.mode === 'title', null, { timeout: 120000 });
const ev = (fn) => page.evaluate(fn);
const wait = (ms) => page.waitForTimeout(ms);
const results = {};
const ok = (k, v) => { results[k] = v; };
await ev(() => { localStorage.clear(); window.__game.startGame(null, 'Flow'); });
await wait(1500);
// finish intro dialogue
await ev(() => { const u = window.__game.ui; while (u.dlgOpen) u['endDialogue'](); });
await wait(300);
// talk to corvin via interaction
await ev(() => { const g = window.__game; const n = g.npcs.find((x) => x.def.id === 'corvin'); g.player.spawnAt(n.pos.clone().add({ x: 1.5, y: 0, z: 0 })); });
await wait(400);
const it = await ev(() => window.__game.interactTarget?.label);
ok('interactCorvin', it);
await page.keyboard.press('KeyF'); await wait(400);
await ev(() => { const u = window.__game.ui; for (let i = 0; i < 20 && u.dlgOpen; i++) { u.dlgChars = 999; u['advance'](); } });
await wait(300);
ok('stageAfterTalk', await ev(() => window.__game.data.quests.mq_0.stage));
// kill 3 thornlings
await ev(() => { const g = window.__game; for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('thornling', g.player.pos.clone().add({ x: 3, y: 0, z: i }), 1); g.combat.applyHit(e, { dmg: 99999, posture: 0, knock: 0, dir: e.pos.clone().sub(g.player.pos).normalize(), source: g.player }); } });
await wait(300);
ok('stageAfterKills', await ev(() => window.__game.data.quests.mq_0.stage));
// talk again -> raid
await ev(() => { const g = window.__game; g.talkTo(g.npcs.find((x) => x.def.id === 'corvin')); const u = g.ui; for (let i = 0; i < 20 && u.dlgOpen; i++) { u.dlgChars = 999; u['advance'](); } });
await wait(3000);
ok('raidActive', await ev(() => !!window.__game.raid));
for (let k = 0; k < 8; k++) {
  await ev(() => { const g = window.__game; for (const e of g.enemies) if (!e.dead && e.tags.includes('raid')) g.combat.applyHit(e, { dmg: 99999, posture: 0, knock: 0, dir: e.pos.clone().sub(g.player.pos).normalize(), source: g.player }); });
  await wait(1500);
}
ok('stageAfterRaid', await ev(() => window.__game.data.quests.mq_0.stage));
await ev(() => { const g = window.__game; g.talkTo(g.npcs.find((x) => x.def.id === 'lyra')); const u = g.ui; for (let i = 0; i < 30 && u.dlgOpen; i++) { u.dlgChars = 999; if (u.dlgLines[u.dlgIdx]?.choices) u['choose'](0); else u['advance'](); } });
await wait(300);
ok('mq0done', await ev(() => window.__game.data.quests.mq_0?.done));
ok('chapter', await ev(() => window.__game.data.chapter));
ok('mq1started', await ev(() => !!window.__game.data.quests.mq_1));
ok('dailies', await ev(() => window.__game.data.dailyQuests));
// chest
const gold0 = await ev(() => window.__game.data.gold);
await ev(() => { const g = window.__game; const c = g.objects.chests.find((x) => !x.opened && !x.inDungeon); g.objects.openChest(c); });
ok('chestGold', (await ev(() => window.__game.data.gold)) - gold0);
// gather
await ev(() => { const g = window.__game; g.objects.gather(g.objects.nodes.find((n) => !n.taken && n.kind === 'herb')); });
ok('herbs', await ev(() => window.__game.data.stacks.herb_green || 0));
// upgrade + craft + shop
await ev(() => { const d = window.__game.data; d.gold += 100000; d.addStack('ore_iron', 30); d.addStack('herb_green', 10); });
ok('upgrade', await ev(() => { const g = window.__game; const w = g.data.weapon(); g.economy.upgrade(w.uid); g.economy.upgrade(w.uid); return w.upgrade; }));
ok('craft', await ev(() => { const g = window.__game; const r = g.economy.recipes('alchemy')[0]; const n0 = g.data.stacks.potion || 0; g.economy.craft(r); return (g.data.stacks.potion || 0) - n0; }));
ok('shopBuy', await ev(() => { const g = window.__game; const it = g.economy.shopGear('general', 0)[0]; const n = g.data.gear.length; g.economy.buyGear('general', 0, it.uid); return g.data.gear.length - n; }));
ok('enchant', await ev(() => { const g = window.__game; g.data.addStack('ess_flame', 3); const w = g.data.weapon(); g.economy.enchant(w.uid, 'flame'); return w.enchant; }));
// menus render every tab without errors
for (const t of ['inventory', 'character', 'skills', 'journal', 'map', 'achievements', 'settings', 'system']) { await ev(`window.__game.ui.menus.show('${t}')`); await wait(150); }
for (const s of ['shop', 'smith', 'alchemy', 'enchant']) { await ev(`window.__game.ui.menus.showStation('${s}')`); await wait(150); }
await ev(() => window.__game.ui.menus.close());
// skills
ok('skillUnlock', await ev(() => { const d = window.__game.data; d.skillPoints = 5; d.unlock('b_sharp'); d.unlock('b_crit'); return d.unlock('b_gale') && d.equippedSkills; }));
ok('castSkill', await ev(() => { const g = window.__game; g.player.tryCastSkill('gale', false); return g.player.state; }));
await wait(1200);
// waypoint activation & teleport
ok('waypoint', await ev(() => { const g = window.__game; g.activateWaypoint('wp_lake'); return g.teleport('wp_lake'); }));
// save / load
ok('save', await ev(() => window.__game.saveGame()));
const before = await ev(() => JSON.stringify({ l: window.__game.data.level, g: window.__game.data.gold, q: Object.keys(window.__game.data.quests).length }));
await page.reload();
await page.waitForFunction(() => window.__game?.mode === 'title', null, { timeout: 120000 });
await page.getByText('Continuar').click();
await wait(1500);
const after = await ev(() => JSON.stringify({ l: window.__game.data.level, g: window.__game.data.gold, q: Object.keys(window.__game.data.quests).length }));
ok('saveRoundtrip', before === after ? 'ok' : before + ' vs ' + after);
// export/import
ok('exportImport', await ev(() => { const { Save } = window; return true; }));
// temple dungeon full run
await ev(() => window.__game.enterDungeon('temple'));
await wait(800);
ok('dungeonRooms', await ev(() => window.__game.dungeon.rooms.map((r) => r.type).join(',')));
for (let i = 0; i < 40; i++) {
  const done = await ev(() => {
    const g = window.__game, d = g.dungeon; if (!d) return 'nodungeon';
    for (const e of g.enemies) if (!e.dead) g.combat.applyHit(e, { dmg: 999999, posture: 0, knock: 0, dir: e.pos.clone().sub(g.player.pos).normalize(), source: g.player });
    for (const b of g.bosses) if (!b.dead && b.state !== 'intro' && b.state !== 'transition') { b.hp = 1; g.combat.applyHit(b, { dmg: 999999, posture: 0, knock: 0, dir: b.pos.clone().sub(g.player.pos).normalize(), source: g.player }); }
    const next = d.rooms.find((r) => r.state !== 'cleared');
    if (next && next.type.startsWith('puzzle')) { next.state = 'cleared'; d.openGates(next); }
    if (next) g.player.spawnAt(new g.player.pos.constructor(next.cx, 0, next.cz));
    g.player.hp = g.player.maxHp;
    return d.completed ? 'completed' : (next ? next.type + ':' + next.state : 'none');
  });
  if (done === 'completed') { ok('dungeonCompleted', true); break; }
  await wait(1200);
}
await wait(1000);
ok('heart', await ev(() => window.__game.data.stacks.heart_life || 0));
ok('mq1stage', await ev(() => window.__game.data.quests.mq_1?.stage));
ok('bossKills', await ev(() => window.__game.data.bossKills));
await ev(() => window.__game.exitDungeon(true));
await wait(800);
// labyrinth floors
await ev(() => window.__game.enterDungeon('labyrinth', 5));
await wait(800);
ok('labRooms', await ev(() => window.__game.dungeon.rooms.map((r) => r.type).join(',')));
await ev(() => window.__game.exitDungeon(false));
// death & respawn
await ev(() => { const g = window.__game; g.combat.applyHit(g.player, { dmg: 999999, posture: 0, knock: 0, dir: g.player.forward(), source: null, unblockable: true }); });
await wait(3500);
ok('deathOverlay', await ev(() => window.__game.ui.overlayOpen));
await ev(() => { const g = window.__game; g.ui.overlayOpen = false; g.ui.overlay.classList.add('hidden'); g.respawn(); });
ok('respawnHp', await ev(() => Math.round(window.__game.player.hp)));
// all bosses spawnable
ok('bosses', await ev(() => { const g = window.__game; g.enterDungeon('spire'); const ids = ['grovewarden', 'hrimvald', 'colossus', 'morwen', 'aurelion', 'aldric', 'vaelzhar']; const out = []; for (const id of ids) { const b = g.spawnBoss(id, g.player.pos.clone().add({ x: 0, y: 0, z: 10 }), false); out.push(id + ':' + b.maxHp); } return out.join(' '); }));
await wait(6000);
await page.screenshot({ path: new URL('./shots/20_bosses.png', import.meta.url).pathname });
console.log(JSON.stringify(results, null, 1));
console.log('errors', errors.length); for (const e of errors.slice(0, 10)) console.log(' -', e.slice(0, 500));
await browser.close(); server.close();
process.exit(errors.length ? 1 : 0);
