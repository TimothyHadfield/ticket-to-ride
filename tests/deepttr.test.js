/* Expert on the USA map (js/deepttr.js): when it plays, what it is told, that our games are unchanged by its record,
   what happens when it fails, and its files. The net itself only runs where EXPERT_RUN=1 is set (GitHub) and in the
   page test (tests/deepttr-ui.mjs). DEEPTTR_JS=<copy> tests another copy of js/deepttr.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const T = require('../js/engine.js'), AI = require('../js/ai.js');
const BR = require('./deepttr-bridge.js'), D = BR.D;
const { loadMap } = require('../tools/sim.js');
const dir = path.join(__dirname, '../js/deepttr'), map = loadMap('usa');
const sheet = JSON.parse(fs.readFileSync(path.join(__dirname, 'deepttr-games.json'), 'utf8'));
const rng = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const game = (n, seed, o = {}) => T.newGame(o.map || map, { seed, deckId: o.deck, options: o.options, seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: i ? 'cpu' : 'human', level: i ? 'expert' : null })) });
const toMove = s => (s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn);
const without = s => { const c = T.clone(s); delete c.pub; return c; };
/** A game some moves on, played by Hard with a few odd moves between. */
function played(n, seed, moves, each) {
  let s = D.start(game(n, seed)); const r = rng(seed);
  for (let i = 0; i < moves && s.phase !== 'over'; i++) { const q = toMove(s); if (each) each(s, q); s = D.step(s, AI.choose(T.view(s, q), q, r() < 0.15 ? 'easy' : 'hard', r)); }
  return s;
}
/** The same table for this seat, with everything it can't see dealt again. */
function redeal(st, seat, r) {
  const s = T.clone(st), cards = s.trainDeck.slice(), tix = s.ticketDeck.slice(), others = s.players.filter((p, i) => i !== seat);
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (const p of others) { for (const c of BR.COL) for (let k = 0; k < p.hand[c]; k++) cards.push(c); tix.push(...p.tickets, ...(p.pending ? p.pending.tickets : [])); }
  mix(cards); mix(tix);
  for (const p of others) { const k = T.handSize(p.hand); p.hand = T.emptyHand(); for (const c of cards.splice(0, k)) p.hand[c]++; p.tickets = tix.splice(0, p.tickets.length); if (p.pending) p.pending.tickets = tix.splice(0, p.pending.tickets.length); }
  s.trainDeck = cards; s.ticketDeck = tix; s.rng = 12345;
  return s;
}
/** A pretend worker: answers with fn(message), or never. */
function pretend(fn) {
  const log = [];
  return { log, make: () => { const w = { terminate() { log.push('stopped'); }, postMessage(m) { log.push(JSON.parse(JSON.stringify(m))); const a = fn(m); if (a) setTimeout(() => w.onmessage({ data: Object.assign({ id: m.id }, a) })); } }; log.push('made'); return w; } };
}
const anyMove = m => { const B = BR.board ? D._x.board() : null, v = m.view; return { a: BR.toAction(B, v, m.seat, BR.legalMoves(B, v, m.seat)[0]) }; };

test('it plays only the setups it was measured on', () => {
  for (const n of [2, 3, 4, 5]) assert.equal(D.fits(D.start(game(n, 5))), D.PLAYERS.includes(n), n + ' players');
  for (const o of [{ deck: '1910' }, { deck: 'bigcities' }, { deck: 'mega' }, { options: { noLongest: true } }, { options: { doubles: true } }, { map: loadMap('europe') }, { map: loadMap('germany') }]) {
    const s = D.start(game(2, 5, o)); assert.equal(D.fits(s), false, JSON.stringify(Object.keys(o))); assert.equal(s.pub, undefined);
  }
  assert.equal(D.fits(D.start(game(2, 5, { options: { noLongest: false } }))), true);
  loadMap('usa');
});
test('a game saved before it existed goes on as it was', () => {
  const s = game(2, 8); let a = s, b = s; const r = rng(1);
  for (let i = 0; i < 60; i++) { const q = toMove(a), m = AI.choose(T.view(a, q), q, 'hard', r); a = T.apply(a, m); b = D.step(b, m); }
  assert.deepEqual(b, a); assert.equal(D.fits(b), false);
});
test('its record changes nothing else in a game, not even the log', () => {
  for (const n of [2, 4]) {
    let a = game(n, 31 + n), b = D.start(game(n, 31 + n)), k = 0; const r = rng(n);
    while (a.phase !== 'over') { const q = toMove(a), m = AI.choose(T.view(a, q), q, r() < 0.3 ? 'easy' : 'hard', r); a = T.apply(a, m); b = D.step(b, m); k++; if (k % 25 === 0) assert.deepEqual(without(b), a); }
    assert.deepEqual(without(b), a); assert.ok(JSON.stringify(b.pub).length < 6000, 'small enough to save');
  }
  const s = played(2, 4, 20), text = JSON.stringify(s), bad = { type: 'claim', seat: toMove(s), route: 'r0', pay: { color: 'red', n: 9, locos: 0 } };
  assert.throws(() => D.step(s, bad)); assert.equal(JSON.stringify(s), text, 'a refused move leaves the game alone');
});
test('hidden cards never reach it: everything it can\'t see is dealt again and it is told the same', async () => {
  let asked = 0, peeks = 0; const r = rng(77);
  for (const n of [2, 3, 5]) {
    const states = []; played(n, 60 + n, 400, (s, q) => { if (states.length < 40 && r() < 0.3) states.push([s, q]); });
    for (const [s, q] of states) {
      const told = async st => { const p = pretend(m => (m.load ? {} : anyMove(m))); await D.create(p.make).choose(st, q).catch(() => {}); return p.log.find(m => m.view); };
      const s2 = redeal(s, q, r), a = await told(s), b = await told(s2);
      assert.deepEqual(Object.keys(a).sort(), ['id', 'seat', 'view']); assert.deepEqual(b, a); asked++;
      // a cheat that reads a hidden hand, a ticket or the next card would have been noticed
      for (const k of ['hand', 'tickets', 'deck']) if (BR.differs(BR.encode(D._x.board(), s.pub, a.view, q, { [k]: s }), BR.encode(D._x.board(), s.pub, a.view, q, { [k]: s2 }))) peeks++;
      if (n === 2) assert.notDeepEqual(s2, s);
    }
  }
  assert.ok(asked > 60); assert.ok(peeks > asked * 2, peeks + ' planted peeks noticed in ' + asked);
});
test('a move our rules refuse is an error, and the program is stopped', async () => {
  const s = played(2, 12, 30), q = toMove(s), p = pretend(m => (m.load ? {} : { a: { type: 'claim', seat: q, route: 'r0', pay: { color: 'red', n: 9, locos: 0 } } }));
  await assert.rejects(D.create(p.make).choose(s, q), /not legal/); assert.equal(p.log.at(-1), 'stopped');
  const o = pretend(m => (m.load ? {} : { a: Object.assign(anyMove(m).a, { seat: 1 - q }) }));
  await assert.rejects(D.create(o.make).choose(s, q), /not legal/);
});
test('a failed load is an error, and the next try starts afresh', async () => {
  let broken = true; const p = pretend(() => (broken ? { error: 'no internet' } : { files: [] })), x = D.create(p.make);
  await assert.rejects(x.load(), /no internet/); assert.equal(x.ready, false);
  broken = false; await x.load(); assert.equal(x.ready, true);
  assert.equal(p.log.filter(m => m === 'made').length, 2);
  await assert.rejects(D.create(() => { throw new Error('no workers here'); }).load(), /no workers/);
});
const soon = (p, ms) => Promise.race([p.then(() => 'done', e => e.message), new Promise(r => setTimeout(() => r('waiting'), ms))]);
test('a download that stops is an error; a slow one that goes on is not', async () => {
  assert.match(await soon(D.create(pretend(() => null).make, { tick: 10, loadMs: 60, hidden: () => false }).load(), 1500), /no answer/);
  // 40 pieces, 15 ms apart: far longer than the limit, never silent for that long
  const make = () => { const w = { terminate() {}, postMessage(m) { let n = 0; const t = setInterval(() => { if (++n < 40) return w.onmessage({ data: { id: m.id, more: true } }); clearInterval(t); w.onmessage({ data: { id: m.id, files: [] } }); }, 15); } }; return w; };
  assert.equal(await soon(D.create(make, { tick: 10, loadMs: 150, hidden: () => false }).load(), 5000), 'done');
});
test('time with the page hidden does not count, for a move or for loading', async () => {
  const s = played(2, 12, 30), q = toMove(s); let hidden = true;
  const o = { tick: 10, moveMs: 60, loadMs: 60, hidden: () => hidden };
  const move = D.create(pretend(m => (m.load ? {} : null)).make, o).choose(s, q), load = D.create(pretend(() => null).make, o).load();
  assert.deepEqual(await Promise.all([soon(move, 400), soon(load, 400)]), ['waiting', 'waiting']);
  hidden = false;
  for (const x of await Promise.all([soon(move, 1500), soon(load, 1500)])) assert.match(x, /no answer/);
});
test('the game log names who played', () => {
  global.window = undefined; const P = require('../js/profile-ttr.js'), X = require('../js/expert.js');
  globalThis.DeepTTR = D; globalThis.TTRExpert = X;
  const end = played(2, 3, 5000); assert.equal(end.phase, 'over');
  assert.equal(P.details(end, 0, map).x.bt, D.TAG);
  assert.equal(P.details(without(end), 0, map).x.bt, X.tag('usa'));
  delete globalThis.DeepTTR; delete globalThis.TTRExpert;
});
test('the files are the built ones, with their notice', () => {
  const sha = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex');
  const sums = Object.fromEntries(fs.readFileSync(path.join(dir, 'SHA256SUMS'), 'utf8').trim().split(/\r?\n/).map(l => l.split(/\s+/).reverse()));
  assert.deepEqual(Object.keys(sums).sort(), ['LICENSE-DeepTTR', 'net.bin', 'net.wasm']);
  for (const f of Object.keys(sums)) assert.equal(sha(f), sums[f], f);
  assert.ok(fs.readFileSync(path.join(__dirname, '../js/deepttr-worker.js'), 'utf8').includes(`FILES = '${crypto.createHash('sha256').update(sums['net.wasm'] + sums['net.bin']).digest('hex').slice(0, 8)}'`), 'the address changes with the files');
  const notice = fs.readFileSync(path.join(__dirname, '../NOTICE'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(notice.includes(fs.readFileSync(path.join(dir, 'LICENSE-DeepTTR'), 'utf8').trim()));
  assert.ok(sheet.length >= 12 && new Set(sheet.map(x => x.n)).size === 4);
});
test('the shipped net plays the recorded games as the original did', { skip: !process.env.EXPERT_RUN && 'runs on GitHub and in the page test' }, async () => {
  const net = await D.open(fs.readFileSync(path.join(dir, 'net.wasm')), fs.readFileSync(path.join(dir, 'net.bin'))), B = D._x.board(), other = []; let asked = 0;
  for (const [i, x] of sheet.entries()) {
    let s = D.start(game(x.n, x.seed));
    for (const [k, m] of x.moves.entries()) {
      const q = s.phase === 'setup' ? [...Array(x.n).keys()].map(j => (s.firstPlayer + j) % x.n).find(j => s.players[j].pending) : s.turn, v = T.view(s, q);
      const want = BR.toAction(B, v, q, m), mine = D.decide(net, v, q); asked++;
      if (JSON.stringify(mine) !== JSON.stringify(want)) other.push(i + ':' + k);
      s = D.step(s, want);
    }
    assert.deepEqual(s.result.rows.map(r => r.total), x.total);
  }
  assert.deepEqual(other, JSON.parse(fs.readFileSync(path.join(__dirname, 'deepttr-run.json'), 'utf8')).others, 'the few other choices are the known ones, of ' + asked);
});
