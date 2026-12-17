// Expert v2.3 made Hard's own code faster (js/ai.js: dijkstra on a heap, legalIn without copying the state) for the
// Expert's playouts. Play quality must not change at all: on every map and player count, at every decision of whole
// games, js/ai.js must choose exactly what the frozen copy from before the change (tests/ai-ref.js) chooses, for
// every level, on the seat's view and on the full-state "lite" worlds the Expert's playouts hand to Hard.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../js/engine.js');
const AI = require('../js/ai.js');
const REF = require('./ai-ref.js');
const EX = require('../js/expert.js');
const { loadMap } = require('../tools/sim.js');
const EXPECT = require('./ai-speed-expect.json'); // recorded with tests/ai-ref.js as Hard (tools: see the test below)

const seatToMove = s => (s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lite = s => Object.assign({}, s, { trainDeck: s.trainDeck.length, ticketDeck: s.ticketDeck.length, longDeck: s.longDeck.length });

const TABLES = [['usa', 2], ['usa', 3], ['usa', 4], ['usa', 5], ['germany', 2], ['germany', 4], ['europe', 3], ['nordic', 2], ['india', 4], ['switzerland', 3]];
for (const [id, n] of TABLES) {
  test(id + ' ' + n + 'p: Hard, Medium and Easy choose exactly as before the speed change', () => {
    const map = loadMap(id);
    let compared = 0;
    for (const seed of [11, 12]) {
      let s = T.newGame(map, { seed: 4000 + seed * 7 + n, seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
      for (let k = 0; k < 400 && s.phase !== 'over'; k++) {
        const p = seatToMove(s), v = T.view(s, p);
        for (const level of ['hard', 'medium', 'easy']) {
          assert.deepStrictEqual(AI.choose(v, p, level, rng(k)), REF.choose(v, p, level, rng(k)), id + ' move ' + k + ' ' + level);
          compared++;
        }
        const w = lite(s); // what the Expert's playouts pass (deck sizes as numbers)
        assert.deepStrictEqual(AI._x.legalIn(v, p), REF._x.legalIn(v, p));
        assert.deepStrictEqual(AI._x.legalIn(w, p), REF._x.legalIn(w, p));
        for (let q = 0; q < n; q++) assert.deepStrictEqual(AI._x.legalIn(w, q), REF._x.legalIn(w, q));
        assert.deepStrictEqual(AI.choose(w, p, 'hard', () => 0.5), REF.choose(w, p, 'hard', () => 0.5), id + ' lite move ' + k);
        if (s.phase === 'main') { // Hard's plan, as the Expert's base policy reads it
          const c1 = AI._x.ctx(v, p, 'hard'), c2 = REF._x.ctx(v, p, 'hard');
          assert.deepStrictEqual(AI._x.plan(c1, c1.openT), REF._x.plan(c2, c2.openT));
        }
        s = T.apply(s, AI.choose(v, p, 'hard', rng(k + 99))); s.log.length = 0;
      }
    }
    assert.ok(compared > 300, 'compared ' + compared);
  });
}

test('the Expert at a fixed budget plays the same moves with the faster Hard (USA 4p, net, c6/f32)', () => {
  // the Expert's search is Hard's playouts: identical Hard moves give identical searches; spot-check the whole thing
  // against recorded moves from before the change (seat 0 of a Hard game, every 9th decision)
  const map = loadMap('usa');
  const E = EX.withKnobs('wusa4p2/c6/f32');
  let s = T.newGame(map, { seed: 4404, seats: Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
  const got = [];
  for (let k = 0; k < 200 && s.phase !== 'over' && got.length < EXPECT.length; k++) {
    const p = seatToMove(s);
    if (p === 0 && k % 9 === 0) { const a = E.choose(T.view(s, p), p, 'expert', rng(k)); got.push(JSON.stringify(a)); }
    s = T.apply(s, AI.choose(T.view(s, p), p, 'hard', rng(k + 7))); s.log.length = 0;
  }
  assert.deepStrictEqual(got, EXPECT);
});
