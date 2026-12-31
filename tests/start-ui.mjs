// The first screen (a picture card per map, one Continue bar), headless iPhone WebKit + laptop Chrome.
//   node tests/start-ui.mjs [shotDir]     SITE_ROOT=<other checkout> tests that one; ONLY=phone|laptop runs one of them
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')), SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
const MAPS = { usa: 'USA', europe: 'Europe', nordic: 'Nordic Countries', india: 'India', switzerland: 'Switzerland', germany: 'Germany' };
// a room this phone is still in: online.js without the network, its lobby comes back on resume()
const ROOM = `export function createOnline() { let f = () => {}; return { on: (k, g) => { if (k === 'change') f = g; }, leave: async () => {}, start: async () => {}, setSeat() {},
  resume: async () => { f({ status: 'lobby', code: '42', isHost: true, mySeat: 0, seats: [{ kind: 'human', name: 'Ann' }, { kind: 'empty' }], options: { mapId: 'india' } }); return true; } }; }
export function findPlayers() {}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

for (const [name, engine, viewport] of [['phone', 'webkit', { width: 393, height: 659 }], ['laptop', 'chromium', { width: 1280, height: 800 }]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  test(name, { timeout: 180000 }, async (t) => {
    const srv = http.createServer(async (q, r) => {
      const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
      if (p === '/js/online.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(ROOM); return; }
      try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    t.after(() => { srv.closeAllConnections(); srv.close(); });
    const browser = await pw[engine].launch(); t.after(() => browser.close());
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'reduce', ...(name === 'phone' ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('coach-offer:ttr-first', '1'); } catch (e) { /* no storage */ } });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const p = await ctx.newPage(), errs = [], URL0 = `http://127.0.0.1:${srv.address().port}/`;
    p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, `${n}-${name}.png`) }); };
    const open = async (h = '') => { await p.goto('about:blank'); await p.goto(URL0 + h); await p.waitForFunction(() => window.TTRApp); await p.waitForTimeout(400); };
    const cards = () => p.locator('[data-st-card]:visible').count();
    const saved = () => p.evaluate(() => { const g = TTRApp.S.play; return g ? { id: g.id, map: g.state.mapId } : null; });
    const quit = () => p.evaluate(() => Profile.stats().games);
    const inGame = () => p.locator('#v-play .supply #p-deck').isVisible();

    await t.test('opening the site shows the six maps on one screen', async () => {
      await open(); assert.equal(await cards(), 6);
      const s = await p.evaluate(() => { const e = document.querySelector('#start'), v = document.querySelector('.tabbar'), foot = document.querySelector('.st-foot').getBoundingClientRect().bottom; return { scroll: e.scrollHeight - e.clientHeight, page: document.documentElement.scrollWidth - innerWidth, foot, bar: v.offsetParent ? v.getBoundingClientRect().top : innerHeight }; });
      assert.ok(s.scroll <= 0 && s.page <= 0 && s.foot <= s.bar, JSON.stringify(s));
      const low = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.st-card')].map((c) => c.offsetHeight))); assert.ok(low >= (name === 'phone' ? 140 : 280), `cards ${low} px tall`);
      assert.equal(await p.locator('[data-st-go]').count(), 0, 'nothing to continue yet');
      assert.ok(await p.locator('a.brand[href="../"]').isVisible(), 'the Hub icon');
    });
    for (const id of Object.keys(MAPS)) await t.test(`${MAPS[id]}: its card opens the setup with that map; back leads to the cards`, async () => {
      await p.click(`[data-st-card="${id}"]`); await p.waitForSelector('#p-start:visible');
      assert.equal(await p.locator('#v-play [name=map]').inputValue(), id); assert.equal(await cards(), 0);
      assert.equal(await p.locator('#sub').textContent(), MAPS[id]);
      if (id === 'europe') { // the browser's Back, then the arrow; a reload keeps the map
        await p.reload(); await p.waitForSelector('#p-start:visible'); assert.equal(await p.locator('#v-play [name=map]').inputValue(), id, 'reloaded in the setup');
        await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(300);
      } else await p.click('.st-back');
      assert.equal(await cards(), 6);
    });
    await t.test('"?" says what the map changes and doesn’t start it', async () => {
      await p.click('[data-st-rules="india"]'); await p.waitForSelector('.sheet.show'); await p.waitForTimeout(200);
      const txt = await p.locator('.sheet').innerText(); assert.match(txt, /India/); assert.match(txt, /Mandala/); assert.doesNotMatch(txt, /Switzerland|Europe/); await shot('rules');
      await p.click('.sheet [data-x]'); await p.waitForTimeout(400); assert.equal(await cards(), 6);
      await p.click('[data-st-rules="usa"]'); await p.waitForSelector('.coach-rules'); await p.click('.coach-x'); await p.waitForTimeout(300); assert.equal(await cards(), 6);
    });
    let g = null;
    await t.test('a game started from a card survives a reload in the middle', async () => {
      await p.click('[data-st-card="switzerland"]'); await p.waitForSelector('#p-start:visible'); await shot('setup'); await p.click('[data-opp="2"]'); await p.click('#p-start');
      await p.waitForFunction(() => { const q = TTRApp.S.play; return q && q.state.players[q.me].pending; });
      await p.evaluate(() => { const q = TTRApp.S.play; TTRApp.Play.act({ type: 'keepTickets', keep: q.state.players[q.me].pending.tickets.slice() }); });
      g = await saved(); assert.equal(g.map, 'switzerland');
      await p.reload(); await p.waitForFunction(() => window.TTRApp); await p.waitForTimeout(500);
      assert.ok(await inGame(), 'straight back in the game'); assert.equal(await cards(), 0); assert.deepEqual(await saved(), g);
    });
    await t.test('Back shows the maps, the computers wait, Continue returns to the same game', async () => {
      await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(1500); assert.equal(await cards(), 6); await shot('continue');
      const at = await p.evaluate(() => TTRApp.S.play.state.log.length); await p.waitForTimeout(1500);
      assert.equal(await p.evaluate(() => TTRApp.S.play.state.log.length), at, 'no moves behind the maps');
      assert.match(await p.locator('[data-st-go]').innerText(), /Continue\s+Switzerland/); assert.match(await p.locator('[data-st-card="switzerland"]').innerText(), /turn/);
      await p.click('[data-st-go]'); await p.waitForTimeout(400); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      // the computer's turn, left in the middle of it: it stops there, and goes on after Continue
      await p.waitForFunction(() => { const q = TTRApp.S.play.state; return q.phase === 'main' && q.turn === 0 && !TTRApp.Play.busy; });
      await p.evaluate(() => { for (let i = 0; i < 2; i++) TTRApp.Play.act({ type: 'draw', from: 'deck' }); document.querySelectorAll('[data-tab=play]').forEach((b) => { if (b.offsetParent) b.click(); }); });
      await p.waitForTimeout(1500); assert.equal(await cards(), 6, 'Play tapped in the game: the maps');
      const st = () => p.evaluate(() => JSON.stringify(TTRApp.S.play.state)); const held = await st(); assert.notEqual(JSON.parse(held).turn, 0); // two computers: at most one move was already on its way
      await p.waitForTimeout(2000); assert.equal(await st(), held, 'the computer waits');
      await p.click('[data-st-go]'); await p.waitForFunction(() => TTRApp.S.play.state.turn === 0, null, { timeout: 15000 });
    });
    await t.test('opening the site again shows the cards with Continue', async () => {
      await open(); assert.equal(await cards(), 6); await p.click('[data-st-go]'); await p.waitForTimeout(400); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      await p.click('[data-tab=lab]:visible'); await p.click('[data-tab=play]:visible'); await p.waitForTimeout(400); assert.ok(await inGame(), 'from another section: the game');
      await p.click('[data-tab=play]:visible'); await p.waitForTimeout(300);
    });
    await t.test('a new game over the saved one asks first; no keeps it, yes counts the loss', async () => {
      const n = await quit();
      for (const [sel, what] of [['[data-st-card="usa"]', 'a card'], ['[data-st-link="learn"]', 'the guided game'], ['[data-st-link="online"]', 'online']]) {
        await p.click(sel); await p.waitForSelector('.sheet [data-ok]'); await p.waitForTimeout(250); assert.match(await p.locator('.sheet').innerText(), /Leave this game\?/, what);
        await p.click('.sheet [data-x]'); await p.waitForTimeout(400); assert.deepEqual(await saved(), g, what); assert.equal(await cards(), 6);
      }
      assert.equal(await quit(), n, 'nothing recorded');
      await p.click('[data-st-card="usa"]'); await p.waitForSelector('.sheet [data-ok]'); await p.waitForTimeout(250); await shot('asks'); await p.click('.sheet [data-ok]');
      await p.waitForSelector('#p-start:visible'); assert.equal(await saved(), null); assert.equal(await quit(), n + 1); assert.equal(await p.locator('#v-play [name=map]').inputValue(), 'usa');
    });
    await t.test('Online and the guided game from the cards', async () => {
      await open(); await p.click('[data-st-link="online"]'); await p.waitForSelector('.sheet [data-join]'); await p.waitForTimeout(250); await p.click('.sheet [data-x]'); await p.waitForTimeout(400); assert.equal(await cards(), 6);
      await p.click('[data-st-link="learn"]'); await p.waitForFunction(() => TTRApp.S.play && TTRApp.S.play.tutorial); await p.waitForTimeout(500); assert.ok(await inGame()); assert.equal(await cards(), 0);
      await p.evaluate(() => { TTRApp.S.play = null; TTRApp.save(); });
    });
    await t.test('straight in: #play, the other sections, a real-table game, an online room', async () => {
      await open('#play'); assert.ok(await p.locator('#p-start').isVisible()); assert.equal(await cards(), 0);
      await open('#lab'); assert.ok(await p.locator('#v-lab').isVisible());
      await p.click('[data-tab=table]:visible'); await p.waitForSelector('#v-table [name=map]'); await p.click('#v-table .btn.primary'); await p.waitForFunction(() => TTRApp.S.table);
      await open(); assert.equal(await cards(), 0); assert.ok(await p.locator('#v-table').isVisible(), 'a real-table game that is on');
      await p.evaluate(() => { TTRApp.S.table = null; TTRApp.save(); localStorage.setItem('ttr:online', '1'); });
      await open(); assert.equal(await cards(), 0); assert.equal(await p.locator('.code-big').innerText(), '42');
    });
    await t.test('a game left over from a room that is gone: a card opens its setup, and the room can still be rejoined', async () => {
      const start = async () => { await p.evaluate(() => { localStorage.removeItem('ttr:online'); }); await open(); await p.click('[data-st-card="switzerland"]'); await p.waitForSelector('#p-start:visible'); await p.click('#p-start'); await p.waitForFunction(() => { const q = TTRApp.S.play; return q && q.state.players[q.me].pending; }); await p.evaluate(() => { const q = TTRApp.S.play; TTRApp.Play.act({ type: 'keepTickets', keep: q.state.players[q.me].pending.tickets.slice() }); }); await open('#play'); };
      await start(); await p.evaluate(() => { TTRApp.S.play.online = true; TTRApp.Play.net = null; }); // no connection, still in memory
      const sheet = await p.evaluate(() => { const e = document.querySelector('.sheet.show'); return e ? e.innerText.slice(0, 200) : ''; }); assert.equal(sheet, '');
      await p.click('[data-tab=play]:visible'); await p.waitForTimeout(300); assert.equal(await cards(), 6);
      await p.click('[data-st-card="india"]'); await p.waitForSelector('#p-start:visible'); assert.equal(await p.locator('#v-play [name=map]').inputValue(), 'india'); assert.equal(await saved(), null);
      await p.evaluate(() => localStorage.setItem('ttr:online', '1')); await open(); assert.equal(await p.locator('.code-big').innerText(), '42', 'rejoined');
      await p.evaluate(() => localStorage.removeItem('ttr:online'));
    });
    await t.test('the maps opened at any point of a computer’s turn: no move lost or played twice', async () => {
      await p.evaluate(() => { TTRApp.S.play = null; TTRApp.save(); localStorage.removeItem('ttr:online'); }); await open(); await p.click('[data-st-card="usa"]'); await p.waitForSelector('#p-start:visible'); await p.click('[data-opp="2"]'); await p.click('#p-start');
      await p.waitForFunction(() => { const q = TTRApp.S.play; return q && q.state.players[q.me].pending; });
      await p.evaluate(() => { const q = TTRApp.S.play; TTRApp.Play.act({ type: 'keepTickets', keep: q.state.players[q.me].pending.tickets.slice() }); }); await open('#play');
      const log = () => p.evaluate(() => TTRApp.S.play.state.log.map((x) => JSON.stringify(x)));
      for (const ms of [0, 150, 400, 900]) {
        await p.waitForFunction(() => { const q = TTRApp.S.play.state; return q.phase === 'main' && q.turn === 0 && !TTRApp.Play.busy; }, null, { timeout: 20000 });
        const before = await log();
        await p.evaluate(() => { for (let i = 0; i < 2; i++) TTRApp.Play.act({ type: 'draw', from: 'deck' }); });
        await p.waitForTimeout(ms); await p.click('[data-tab=play]:visible'); await p.click('[data-st-go]'); // straight back, a move may be on its way
        await p.waitForTimeout(ms); await p.click('[data-tab=play]:visible'); await p.waitForTimeout(1500); const held = await log(); await p.click('[data-st-go]');
        await p.waitForFunction(() => TTRApp.S.play.state.turn === 0 && !TTRApp.Play.busy, null, { timeout: 20000 });
        const after = await log(); assert.deepEqual(after.slice(0, before.length), before); assert.deepEqual(after.slice(0, held.length), held, 'nothing lost');
        const turns = await p.evaluate((n) => TTRApp.S.play.state.log.slice(n).map((x) => x.seat ?? x.p ?? x.player), before.length);
        const runs = turns.filter((x) => x != null).filter((x, i, a) => x !== a[i - 1]); assert.deepEqual(runs, [0, 1, 2], `each player had one turn (${ms} ms): ${JSON.stringify(turns)}`);
      }
    });
    await t.test('no page errors', () => assert.deepEqual(errs, []));
  });
}
