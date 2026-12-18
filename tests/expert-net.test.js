// Expert's evaluator and value net (js/expert-eval.js, js/expert-net-w.js): the page's JS net gives the same chances
// as PyTorch did on held-out training records, the numbers from a sampled world equal the numbers from the seat's
// real view (so the net never reads a rival's hidden cards), and a truncated search answers legally.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const T = require('../js/engine.js');
const AI = require('../js/ai.js');
const EV = require('../js/expert-eval.js');
const EX = require('../js/expert.js');
const { loadMap } = require('../tools/sim.js');

const W = require('../js/expert-net-usa.js');
const seatToMove = s => s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a record (tools/net-data.js layout) back into the net's inputs
function inputsOf(buf, L) {
  const h = new Uint32Array(buf.buffer, buf.byteOffset, 4), n = h[1] & 15;
  const b = new Float16Array(buf.buffer.slice(buf.byteOffset + L.headBytes, buf.byteOffset + L.recBytes));
  const NF = L.NR + L.ND, f = [];
  for (let j = 0; j < n; j++) f.push(Float32Array.from(b.subarray(L.f + j * NF, L.f + (j + 1) * NF)));
  const own = Int8Array.from(b.subarray(L.own, L.own + L.routes));
  const tix = Array.from(b.subarray(L.tix, L.tix + L.ntix)).filter(t => t >= 0);
  return { g: Float32Array.from(b.subarray(L.g, L.g + L.NG)), f, own, tix };
}

// the shipped nets (js/): USA 2p (phase 2), Germany 2p, USA 3p and USA 4p (phase 3)
for (const [id, file] of [['usa', '../js/expert-net-usa.js'], ['germany', '../js/expert-net-germany.js'], ['usa-3p', '../js/expert-net-usa-3p.js'], ['usa-4p', '../js/expert-net-usa-4p.js']]) {
  test(id + ': JS net = PyTorch on 20 held-out records (float16 weights)', () => {
    const NW = require(file);
    const chk = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'nets', 'expert-net-' + id + '-check.json'), 'utf8'));
    assert.strictEqual(NW.meta.map, id.split('-')[0]);
    assert.strictEqual(NW.meta.players, /-\dp$/.test(id) ? +id.slice(-2, -1) : 2);
    let worst = 0;
    chk.records.forEach((r, i) => {
      const p = EV.netForward(NW, inputsOf(Buffer.from(r, 'base64'), chk.layout));
      p.forEach((x, j) => { worst = Math.max(worst, Math.abs(x - chk.chances[i][j])); });
    });
    assert.ok(worst < 1e-4, 'largest difference ' + worst);
  });
}

test("the numbers from a sampled world equal the seat's real view: rivals' hidden cards are never read", () => {
  const map = loadMap('usa');
  let s = T.newGame(map, { seed: 99, seats: [0, 1].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
  let checked = 0;
  for (let k = 0; k < 160 && s.phase !== 'over'; k++) {
    const p = seatToMove(s);
    if (k % 10 === 5 && s.phase === 'main') {
      const viewer = 1 - p, v = T.view(s, viewer);
      // the same position with the rival's hand and tickets swapped for others
      const s2 = T.clone(s), r = s2.players[p];
      const cards = T.handSize(r.hand); r.hand = T.emptyHand(); r.hand.red = cards;
      r.tickets = r.tickets.map((t, i) => (t + 7 + i) % 30);
      const a = EV.netInputs(v, viewer), b = EV.netInputs(s, viewer), c = EV.netInputs(s2, viewer);
      assert.deepStrictEqual(b, a); assert.deepStrictEqual(c, a);
      assert.strictEqual(EV.netValue(W, s2, viewer), EV.netValue(W, v, viewer));
      checked++;
    }
    s = T.apply(s, AI.choose(T.view(s, p), p, 'hard')); s.log.length = 0;
  }
  assert.ok(checked >= 10);
});

test('without a net for the map and player count, screening knobs play exactly the phase-1 search', () => {
  const S = EX.withKnobs('c6/f24/vnet'), B = EX.withKnobs('b48');
  let compared = 0;
  for (const [id, n] of [['europe', 4], ['europe', 2]]) { // USA 3p and 4p have their own nets since phase 3
    const map = loadMap(id);
    let s = T.newGame(map, { seed: 31, seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
    for (let k = 0; k < 90 && s.phase !== 'over'; k++) {
      const p = seatToMove(s);
      if (k % 15 === 7 && s.phase === 'main' && !s.drew) {
        const v = T.view(s, p);
        const a = S.choose(v, p, 'expert', rng(k)), sa = S.stats(), b = B.choose(v, p, 'expert', rng(k)), sb = B.stats();
        assert.deepStrictEqual(a, b); assert.strictEqual(sa.playouts, sb.playouts); assert.ok(!sa.screen);
        compared++;
      }
      s = T.apply(s, AI.choose(T.view(s, p), p, 'hard')); s.log.length = 0;
    }
  }
  assert.ok(compared >= 6);
});

test('the default Expert (v2) screens then verifies on USA 2p, legally, and plays v1 elsewhere', () => {
  assert.strictEqual(EX.DEFAULT.screen, 6); assert.strictEqual(EX.DEFAULT.verify, 32); assert.strictEqual(EX.DEFAULT.leaf, 'net');
  assert.match(EX.tag('usa'), /^expert@v2\.3\/b48\/s0\/neutral$/);
  const E = EX.withKnobs('');
  const map = loadMap('usa');
  let s = T.newGame(map, { seed: 8, seats: [0, 1].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
  let screened = 0, verified = 0;
  for (let k = 0; s.phase !== 'over' && k < 400; k++) {
    const p = seatToMove(s), v = T.view(s, p);
    const a = p === 1 ? E.choose(v, p, 'expert', rng(k + 3)) : AI.choose(v, p, 'hard');
    const st = p === 1 && E.stats();
    if (st && st.screen) { screened++; if (st.hardValue != null) verified++; }
    s = T.apply(s, a); s.log.length = 0;
  }
  assert.strictEqual(s.phase, 'over');
  assert.ok(screened >= 5 && verified >= 1, 'screened ' + screened + ', verified ' + verified);
});

test('a truncated search (net at the leaves) answers with legal moves', () => {
  const E = EX.withKnobs('b16/d10/vnet/c0');
  const map = loadMap('usa');
  let s = T.newGame(map, { seed: 5, seats: [0, 1].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
  let searched = 0;
  for (let k = 0; s.phase !== 'over' && k < 400; k++) {
    const p = seatToMove(s), v = T.view(s, p);
    const a = p === 0 ? E.choose(v, p, 'expert', rng(k + 1)) : AI.choose(v, p, 'hard');
    if (p === 0 && E.stats() && E.stats().playouts) searched++;
    s = T.apply(s, a); s.log.length = 0;
  }
  assert.strictEqual(s.phase, 'over');
  assert.ok(searched >= 5, 'searched ' + searched);
});
