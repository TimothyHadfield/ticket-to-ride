// Expert computer (js/expert.js): legal moves on every map, fair (only its seat's view), never targets the human,
// never changes Hard, and an 'expert' seat reaching ai.js plays Hard (not Medium). Small budgets keep this quick.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/engine.js');
const AI = require('../js/ai.js');
const EX = require('../js/expert.js');
const { loadMap } = require('../tools/sim.js');

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const seatToMove = s => s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn;
const E = EX.withKnobs('b8');

// a Hard game up to move k
function hardGame(id, n, seed, k) {
  const map = loadMap(id);
  let s = T.newGame(map, { seed, seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
  for (let i = 0; i < k && s.phase !== 'over'; i++) { const p = seatToMove(s); s = T.apply(s, AI.choose(T.view(s, p), p, 'hard')); s.log.length = 0; }
  return s;
}

for (const [id, n] of [['usa', 2], ['europe', 3], ['germany', 2], ['switzerland', 2], ['nordic', 2], ['india', 4]]) {
  test(id + ' ' + n + 'p: Expert always answers with a legal move', () => {
    let asked = 0, searched = 0;
    for (let k = 0; k < 120; k += 9) {
      const s = hardGame(id, n, 300 + k, k);
      if (s.phase === 'over') break;
      const seat = seatToMove(s);
      const a = E.choose(T.view(s, seat), seat, 'expert', rng(k + 1));
      assert.ok(a && a.type && typeof a.why === 'string', 'no action: ' + JSON.stringify(a));
      assert.doesNotThrow(() => T.apply(s, a), 'illegal: ' + JSON.stringify(a));
      asked++; if (E.stats() && E.stats().playouts) searched++;
    }
    assert.ok(asked >= 8 && searched >= 3, 'asked ' + asked + ', searched ' + searched);
  });
}

// mid-game USA position where Expert searches (several candidates)
function midGame() {
  for (let k = 30; k < 80; k++) {
    const s = hardGame('usa', 2, 77, k);
    const seat = seatToMove(s), v = T.view(s, seat);
    if (s.phase === 'main' && s.drew === 0 && !s.players[seat].pending && EX._x.candidates(v, seat, AI.choose(v, seat, 'hard'), EX.parseKnobs('')).length >= 4) return s;
  }
  throw new Error('no searched position');
}

test('fair: what its seat cannot see (rival hand and tickets, deck order, returned tickets) does not change its move', () => {
  const s = midGame(), seat = s.turn, other = 1 - seat;
  const s2 = T.clone(s);
  // swap the rival's hand and tickets for others of the same size, reorder both decks (returned tickets sit at the
  // bottom of the ticket deck: move them to the top)
  const rh = s2.players[other].hand, pool = s2.trainDeck;
  const cards = []; for (const c in rh) for (let i = 0; i < rh[c]; i++) cards.push(c);
  s2.players[other].hand = T.emptyHand();
  for (let i = 0; i < cards.length; i++) { const c = pool[i]; s2.players[other].hand[c]++; pool[i] = cards[i]; }
  const kept = s2.players[other].tickets.length;
  const swapT = s2.ticketDeck.splice(0, kept); s2.ticketDeck.push(...s2.players[other].tickets); s2.players[other].tickets = swapT;
  s2.trainDeck.reverse(); s2.ticketDeck.reverse(); s2.rng = 12345;
  assert.notDeepStrictEqual(s2.players[other].tickets, s.players[other].tickets);
  assert.deepStrictEqual(T.view(s2, seat), T.view(s, seat)); // the seat's view is the same...
  const a1 = E.choose(T.view(s, seat), seat, 'expert', rng(5)), st1 = E.stats();
  const a2 = E.choose(T.view(s2, seat), seat, 'expert', rng(5)), st2 = E.stats();
  assert.ok(st1.playouts > 0, 'the position must be searched');
  assert.deepStrictEqual(a2, a1); // ...so the move is the same
  assert.strictEqual(st2.winRate, st1.winRate);
});

test('never gangs up: who is human or which level a seat plays does not change its move', () => {
  const s = midGame(), seat = s.turn;
  const s2 = T.clone(s);
  s2.players.forEach((p, i) => { p.kind = i === seat ? 'cpu' : (p.kind === 'human' ? 'cpu' : 'human'); p.name = 'Seat ' + (9 - i); p.level = i === seat ? 'expert' : (p.level === 'hard' ? null : 'hard'); });
  const a1 = E.choose(T.view(s, seat), seat, 'expert', rng(8));
  const a2 = E.choose(T.view(s2, seat), seat, 'expert', rng(8));
  assert.deepStrictEqual(a2, a1);
});

test('Expert never changes Hard: HARD knobs are the same after Expert moves', () => {
  const before = JSON.stringify(AI.HARD);
  const s = midGame();
  E.choose(T.view(s, s.turn), s.turn, 'expert', rng(2));
  assert.strictEqual(JSON.stringify(AI.HARD), before);
});

test("an 'expert' seat that reaches ai.js (online, fallback) plays Hard, not Medium", () => {
  let differs = 0;
  for (let k = 0; k < 60; k += 3) {
    const s = hardGame('usa', 2, 41, k), seat = seatToMove(s), v = T.view(s, seat);
    const hard = AI.choose(v, seat, 'hard'), medium = AI.choose(v, seat, 'medium');
    assert.deepStrictEqual(AI.choose(v, seat, 'expert'), hard);
    if (JSON.stringify(hard) !== JSON.stringify(medium)) differs++;
  }
  assert.ok(differs > 0); // Hard and Medium really do differ on these positions
});

test('budget per map: the page default is 48, Germany keeps its own 16; a named budget always wins', () => {
  assert.strictEqual(EX.DEFAULT.budget, 48);
  assert.match(EX.tag('usa'), /\/b48\//);
  assert.match(EX.tag('germany'), /\/b16\//);
  // exactly what the page runs: the Worker (js/expert-worker.js) and the client's fallback (js/expert-client.js)
  const page = knobs => EX.withKnobs(Object.assign({}, EX.parseKnobs(knobs || ''), { maxMs: 4000 }));
  assert.match(page(null).tag('germany'), /\/b16\//);
  assert.match(page(null).tag('usa'), /\/b48\//);
  assert.match(page('b48').tag('germany'), /\/b48\//);        // a named budget wins
  assert.match(EX.withKnobs('b48').tag('germany'), /\/b48\//); // arena tables name their budget
  assert.match(EX.withKnobs({ budget: 24 }).tag('germany'), /\/b24\//);
  // and the search really spends the map's own knobs: Germany (phase 3) screens 2 short playouts a candidate with its
  // net, then verifies with 12 full games a side; USA 2p screens 6 and verifies with 32
  const playouts = id => {
    let most = 0, screened = 0;
    for (let k = 20; k < 120; k += 10) {
      const s = hardGame(id, 2, 900 + k, k);
      if (s.phase !== 'main') continue;
      page(null).choose(T.view(s, s.turn), s.turn, 'expert', rng(k));
      const st = EX.stats();
      if (st.screen) { screened++; assert.ok(st.playouts <= (id === 'germany' ? 3 * st.candidates + 24 : 6 * st.candidates + 64), id + ' playouts ' + st.playouts); }
      most = Math.max(most, st.playouts);
    }
    return { most, screened };
  };
  const de = playouts('germany');
  assert.ok(de.most > 0 && de.screened > 0, 'Germany ' + JSON.stringify(de));
  assert.match(page(null).tag('germany'), /\/b16\/.*\/c3\/f12\/e-0\.02\/p1$/);
  assert.ok(playouts('usa').most > 16);
});

test('the arena: two halves merged = one run (wins, games, intervals)', () => {
  const A = require('./arena.js'), M = require('./arena-merge.js');
  const o = A.parse(['8', '--cand', 'tests/baseline-ai.js:hard']);
  const whole = A.runRange(o, 0, 8);
  const part = (a, b) => A.toJson(Object.assign({}, o, { range: [a, b] }), A.runRange(o, a, b), 1, 1);
  const m = M.merge([part(0, 4), part(4, 8)]);
  assert.strictEqual(m.games, 8);
  assert.deepStrictEqual(m.raw.entryWins, whole.entryWins);
  assert.strictEqual(m.report.interval95, A.report(o, whole).interval95);
});
