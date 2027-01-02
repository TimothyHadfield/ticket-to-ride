/* Expert on the USA map in a real page, iPhone size in Safari's engine and laptop size in Chrome:
     node tests/deepttr-ui.mjs [shots folder]        (ONLY=phone or ONLY=laptop; PART=exits stops after 2b; SITE_ROOT=<folder> tests another copy)
   1. nothing of the net is fetched until Expert is picked on a setup it plays, not even by the offline worker
   2. a failed load says so, starts no game, and "another level" and "Try again" work; while loading the page says so
   3. a game: every Expert move is the net's, its worker is told one seat's view and nothing else
   4. the net in the page picks what it picked when it was built (tests/deepttr-games.json)
   2b. leaving a game it couldn't play on is never a loss, whichever way out, challenge games too; a download that stops
       in the middle is said as well
   5. it also plays after a reload without internet; when it fails in a game nobody plays for it
   6. Europe, USA 1910 and a game saved before all this: Expert is the one it was, and nothing is fetched */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
const ROOT = process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const read = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8')), games = read('tests/deepttr-games.json').slice(0, 4), known = read('tests/deepttr-run.json').others;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
let down = false, broken = false, stall = false, late = 0, got = [];
const net = p => /\/deepttr\/net\./.test(p), files = () => got.filter(net);
const server = createServer(async (q, r) => {
  if (down) return q.socket.destroy();
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/game/, ''); if (p.endsWith('/')) p += 'index.html';
  got.push(p);
  if (broken && net(p)) { r.writeHead(500); return r.end(); }
  if (stall && /net\.bin/.test(p)) { r.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': 5244353 }); return r.write(Buffer.alloc(200000)); } // and then nothing
  if (late && net(p)) await new Promise(f => setTimeout(f, late));
  try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_ = `http://localhost:${server.address().port}/game/`;
let bad = 0;
const ok = (n, good, info) => { if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + n + (info === undefined ? '' : '  ' + JSON.stringify(info))); };
setTimeout(() => { console.log('FAIL out of time'); process.exit(3); }, 1500000).unref();

// every message to a worker, and which worker
const spy = () => {
  const Real = window.Worker; window.__asked = [];
  window.Worker = class extends Real { constructor(u, o) { super(u, o); this.__u = String(u); } postMessage(m, t) { if (m && m.view) window.__asked.push({ to: /deepttr/.test(this.__u) ? 'net' : 'old', m: JSON.parse(JSON.stringify(m)) }); return super.postMessage(m, t); } };
};
// my side of the game is played by Medium; the computers play as the page lets them
const turn = p => p.evaluate(() => {
  const A = window.TTRApp, g = A.S.play; if (!g) return 'none';
  const s = g.state, me = g.me; if (s.phase === 'over') return 'over';
  if (s.phase === 'setup' ? !s.players[me].pending : s.turn !== me) return 'wait';
  if (A.Play.exDown) return 'sheet';
  const ok = document.querySelector('.sheet [data-ok]');
  const a = TTRAI.choose(TTR.view(s, me), me, 'medium');
  if (ok) { for (const t of s.players[me].pending.tickets) { const b = document.querySelector(`.sheet [data-i="${t}"]`); if ((b.getAttribute('aria-pressed') === 'true') !== a.keep.includes(t)) b.click(); } document.querySelector('.sheet [data-ok]').click(); return 'kept'; }
  A.Play.act(a); return 'moved';
});
const count = p => p.evaluate(() => window.__asked.filter(x => x.to === 'net').length);
const turnNo = p => p.evaluate(() => (TTRApp.S.play ? TTRApp.S.play.state.turnNo : -1));
async function play(p, moves, ms) { const end = Date.now() + ms, from = await count(p); while (Date.now() < end) { const t = await turn(p); if (t === 'over' || await count(p) >= from + moves) return true; await p.waitForTimeout(t === 'wait' ? 60 : 30); } return false; }

for (const [name, engine, width, height] of [['phone', 'webkit', 393, 659], ['laptop', 'chromium', 1366, 768]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  down = broken = false; got = [];
  const b = await pw[engine].launch(), c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: name === 'phone' }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(30000);
  const shot = async n => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: join(shots, `ttr-${n}-${name}.png`) }); } };
  const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const title = () => p.evaluate(() => (document.querySelector('.sheet.show h2') || {}).textContent || '');
  const ready = async () => { await p.waitForFunction(() => window.TTRApp && window.DeepTTR); await p.waitForTimeout(500); };
  const offer = async () => { const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); };
  const setup = async id => { await ready(); await p.evaluate(m => { const A = TTRApp; A.S.settings.speed = 'fast'; A.save(); const card = document.querySelector(`[data-st-card="${m}"]`); if (card) card.click(); }, id); await p.waitForSelector('#p-start'); await p.waitForTimeout(300); await offer(); };
  await c.addInitScript(spy);
  await p.goto(URL_); await setup('usa');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(3000);
  ok(`${name}: nothing of the net is fetched before Expert is picked`, !files().length, files());

  // the strength line: the net's own number, and the old Expert's with a deck the net doesn't play
  const line = () => p.textContent('#p-strength'), one = await line();
  await p.selectOption('[name=deck]', '1910'); await p.waitForTimeout(300); const two = await line();
  await p.selectOption('[name=deck]', 'classic'); await p.waitForTimeout(300);
  ok(`${name}: Expert beats Hard 94%, with the 1910 tickets 87%`, /Expert beats Hard 94%/.test(one) && /Expert beats Hard 87%/.test(two) && /Expert beats Hard 94%/.test(await line()), [one, two]);

  // 2. it can't load
  broken = true;
  await p.click('[data-lv="0"][data-l="expert"]'); await p.waitForTimeout(500);
  await p.locator('#p-start').scrollIntoViewIfNeeded(); await shot('setup'); ok(`${name}: the setup fits`, await fits());
  await p.click('#p-start'); await p.waitForSelector('.sheet [data-again]'); await shot('failed');
  ok(`${name}: a failed load says so and no game starts`, await title() === 'Expert could not load' && await turnNo(p) === -1);
  await p.click('.sheet [data-other]'); await p.waitForTimeout(400);
  ok(`${name}: "another level" goes back to the levels`, await p.isVisible('[data-l="hard"]') && !(await p.$('.sheet.show')));
  await p.click('#p-start'); await p.waitForSelector('.sheet [data-again]');
  broken = false; late = 4000; await p.click('.sheet [data-again]'); await p.waitForTimeout(400);
  ok(`${name}: while it loads, the page says so and no game starts`, await title() === 'Loading Expert' && await turnNo(p) === -1); await shot('loading');
  await p.waitForFunction(() => TTRApp.S.play, null, { timeout: 60000 }); late = 0;
  ok(`${name}: fetched once it was picked`, files().length > 0, [...new Set(files())]);

  // 2b. ways out of a game it can't play on
  const stats = () => p.evaluate(() => { const s = Profile.stats(); return s.games + ' games, ' + s.losses + ' lost'; });
  const drop = () => p.evaluate(async () => { for (const k of await caches.keys()) { const x = await caches.open(k); for (const r of await x.keys()) if (/deepttr\/net\./.test(r.url)) await x.delete(r); } });
  const newGame = async challenge => {
    broken = stall = false; await p.evaluate(c => { window.onbeforeunload = null; Profile.setChallenge(c); TTRApp.Play.gen++; TTRApp.S.play = null; TTRApp.save(); }, challenge);
    await p.goto(URL_ + '#home'); await p.reload(); await setup('usa');
    await p.click('[data-lv="0"][data-l="expert"]'); await p.click('#p-start'); await p.waitForFunction(() => TTRApp.S.play, null, { timeout: 60000 });
    await p.waitForTimeout(300); if (!(await play(p, 2, 60000))) throw new Error('no game');
    await p.waitForFunction(() => { const s = TTRApp.S.play.state; return s.phase !== 'setup' && s.turn === 0 && !TTRApp.Play.busy; });
  };
  const until = async (f, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await turn(p); await p.waitForTimeout(60); } return false; };
  const failed = async () => !!(await p.$('.sheet [data-again]'));
  const fail = async () => { await drop(); await p.evaluate(() => { window.onbeforeunload = null; }); broken = true; await p.reload(); await ready(); if (!(await until(failed, 30000))) throw new Error('no failure'); };
  const leave = async how => { // the box that asks: what it says, then yes
    await p.waitForFunction(() => /Leave this game/.test((document.querySelector('.sheet.show h2') || {}).textContent || '') || document.querySelector('.pf-ask'), null, { timeout: 4000 }).catch(() => {});
    const said = await p.evaluate(() => (document.querySelector('.pf-ask') || document.querySelector('.sheet.show') || document.body).innerText), plain = await title() === 'Leave this game?';
    if (plain) await p.click('.sheet [data-ok]'); await p.waitForTimeout(500);
    ok(`${name}: ${how}: not counted, and it doesn't say so`, plain && !/count(s|ed) as a loss/.test(said) && !(await p.evaluate(() => TTRApp.S.play)) && await stats() === '0 games, 0 lost', await stats());
  };
  for (const challenge of [false, true]) {
    const kind = challenge ? 'challenge game' : 'game';
    await newGame(challenge); await fail(); await p.click('.sheet [data-other]'); await leave(kind + ', "Choose another level"');
    await newGame(challenge); await fail(); broken = true; await p.mouse.click(5, 5); await p.waitForTimeout(400); await p.reload(); await ready();
    await p.evaluate(() => { TTRApp.Play.confirmNew(); }); await leave(kind + ', message closed, reloaded, then New game');
  }
  // Expert comes back while the box that asks is open: what it said holds
  await newGame(false); await fail(); broken = false; await p.click('.sheet [data-other]'); await p.waitForTimeout(400);
  await p.evaluate(() => TTRApp.Play.pump()); await p.waitForFunction(() => !TTRApp.S.play.netDown && !TTRApp.Play.busy, null, { timeout: 30000 });
  await leave('game, Expert plays again while the box is open');
  await newGame(true); await fail(); await p.evaluate(() => { TTRApp.Play.startDaily(); }); await p.waitForFunction(() => TTRApp.S.play && TTRApp.S.play.daily, null, { timeout: 8000 }).catch(() => {});
  ok(`${name}: challenge game, today's Daily instead: not counted`, await p.evaluate(() => !!TTRApp.S.play.daily) && await stats() === '0 games, 0 lost', await stats());
  // a download that stops in the middle: may be left at once, and is said after half a minute
  if (name === 'phone') {
    await newGame(false); await drop(); await p.evaluate(() => { window.onbeforeunload = null; }); stall = true; await p.reload(); await ready();
    await until(() => p.evaluate(() => TTRApp.S.play.state.turn === 1), 20000); await p.waitForTimeout(2600);
    ok(`${name}: while the download hangs, leaving isn't a loss either`, await p.evaluate(() => TTRApp.Play.netDown && TTRApp.Play.netDown()) === true);
    ok(`${name}: a download that stops in the middle is said`, await p.waitForSelector('.sheet [data-again]', { timeout: 45000 }).then(() => true, () => false));
    stall = false; await p.click('.sheet [data-again]', { timeout: 2000 }).catch(() => {});
    ok(`${name}: once it plays again, leaving counts as before`, await play(p, 1, 30000) && await p.waitForFunction(() => !TTRApp.S.play.netDown && !TTRApp.Play.busy, null, { timeout: 10000 }).then(() => true, () => false)
      && await p.evaluate(async () => { TTRApp.Play.confirmNew(); await new Promise(f => setTimeout(f, 400)); const t = document.querySelector('.sheet.show'); const said = t.innerText; t.querySelector('[data-x]').click(); return /counts as a loss/.test(said); }));
  }
  if (process.env.PART === 'exits') { await b.close(); continue; }
  await newGame(false); await p.evaluate(() => { window.__asked = []; });

  // 3. a game
  ok(`${name}: fourteen Expert moves in a game`, await play(p, 14, 90000)); await p.waitForTimeout(600); await shot('game');
  const asked = await p.evaluate(() => window.__asked);
  ok(`${name}: every Expert move was the net's`, asked.every(x => x.to === 'net') && await p.evaluate(() => window.__ttrExpert.by === 'deepttr'));
  ok(`${name}: told one seat's view and nothing else`, asked.length >= 14 && asked.every(({ m }) => Object.keys(m).sort().join() === 'id,seat,view' && m.seat === 1 && m.view.viewer === 1 && m.view.players[0].hand === null && m.view.players[0].tickets === null && typeof m.view.trainDeck === 'number' && typeof m.view.ticketDeck === 'number' && !m.view.rng));

  // 4. the recorded games, through the page's own worker
  const sheet = await p.evaluate(async games => {
    const D = window.DeepTTR, T = window.TTR, map = T.maps.usa, x = D._x, B = x.board(), net = D.create(() => new Worker('js/deepttr-worker.js?graph=15&engine=24&deepttr=1')), other = [], ms = []; let n = 0;
    for (const [i, g] of games.entries()) {
      let s = D.start(T.newGame(map, { seed: g.seed, seats: Array.from({ length: g.n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'expert' })) }));
      for (const [k, m] of g.moves.entries()) {
        const q = s.phase === 'setup' ? [...Array(g.n).keys()].map(j => (s.firstPlayer + j) % g.n).find(j => s.players[j].pending) : s.turn, want = x.toAction(B, T.view(s, q), q, m), t = performance.now(), r = await net.choose(s, q);
        ms.push(performance.now() - t); n++; if (JSON.stringify(r.a) !== JSON.stringify(want)) other.push(i + ':' + k); s = D.step(s, want);
      }
    }
    ms.sort((a, b) => a - b); return { n, other, mid: Math.round(ms[ms.length >> 1]), longest: Math.round(ms[ms.length - 1]) };
  }, games);
  ok(`${name}: same choices as when it was built, ${sheet.n} turns`, JSON.stringify(sheet.other) === JSON.stringify(known.filter(k => +k.split(':')[0] < games.length)), sheet);

  // 5. no internet, then a failure in the middle of a game
  await p.waitForTimeout(1500); down = true;
  await p.goto(URL_ + '#play').catch(() => {}); await p.reload(); await ready();
  ok(`${name}: three more moves after a reload without internet`, await play(p, 3, 60000) && await p.evaluate(() => DeepTTR.ready()));
  await p.evaluate(async () => { for (const k of await caches.keys()) { const x = await caches.open(k); for (const r of await x.keys()) if (/deepttr\/net\./.test(r.url)) await x.delete(r); } });
  down = false; broken = true; await p.reload(); await ready();
  const no = async () => { const n = await turnNo(p), ex = await p.evaluate(() => JSON.stringify(TTRApp.S.play.state.players[1])); return [n, ex]; };
  for (let i = 0; i < 300 && !(await p.$('.sheet [data-again]')); i++) { await turn(p); await p.waitForTimeout(60); }
  const before = await no(); await p.waitForTimeout(800); await shot('failed-game');
  ok(`${name}: it fails in a game: the page says so and nobody plays for it`, await title() === 'Expert could not load' && JSON.stringify(await no()) === JSON.stringify(before), { turn: before[0] });
  await p.mouse.click(5, 5); await p.waitForTimeout(500); await shot('failed-toast');
  ok(`${name}: put away, the message stays with its button`, /Expert could not load\s*Try again/.test(await p.textContent('.toast.show').catch(() => '')));
  broken = false; await p.click('.toast.show button');
  ok(`${name}: trying again goes on with the same game`, await play(p, 2, 60000) && await turnNo(p) >= before[0]);
  // Undo in such a game
  await p.waitForFunction(() => { const s = TTRApp.S.play.state; return s.phase === 'over' || (s.turn === 0 && !TTRApp.Play.busy); });
  if (await p.evaluate(() => TTRApp.Play.canUndo())) { await p.evaluate(() => TTRApp.Play.undo()); ok(`${name}: it goes on after Undo`, await play(p, 2, 60000)); }
  ok(`${name}: fits, no page errors`, await fits() && !errs.length, errs);

  // 6. everywhere else Expert is the one it was
  await p.evaluate(() => { const s = TTRApp.S.play.state; delete s.pub; TTRApp.save(); }); got = [];
  await p.evaluate(() => { window.__asked = []; });
  const old = async (label, ms) => { const end = Date.now() + ms; while (Date.now() < end && !(await p.evaluate(() => window.__asked.length))) { await turn(p); await p.waitForTimeout(80); } const to = await p.evaluate(() => window.__asked.map(x => x.to)); ok(`${name}: ${label}: Expert is the one it was`, to.length > 0 && to.every(x => x === 'old') && !files().length, { asked: to.length, files: files().length }); };
  await p.reload(); await ready(); await old('a game saved before', 60000);
  for (const [id, deck] of [['europe', null], ['usa', '1910']]) {
    await p.evaluate(() => { TTRApp.Play.gen++; TTRApp.S.play = null; TTRApp.save(); window.onbeforeunload = null; });
    await p.goto(URL_ + '#home'); await p.reload(); got = []; await setup(id);
    if (deck) { await p.selectOption('[name=deck]', deck); }
    await p.click('[data-lv="0"][data-l="expert"]'); await p.waitForTimeout(300); await p.evaluate(() => { window.__asked = []; });
    if (!deck) got = [];
    if (deck) { await p.waitForTimeout(500); got = []; }
    await p.click('#p-start'); await p.waitForFunction(() => TTRApp.S.play); await old(id + (deck ? ' ' + deck : ''), 60000);
  }
  await b.close();
}
server.closeAllConnections(); server.close();
console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exitCode = bad ? 1 : 0;
