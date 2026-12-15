// Training data for Expert's value net (docs/expert-computer-plan.md, phase 2).
//   node tools/net-data.js --from 0 --to 2000 [--seed 7001] [--map usa] [--players 2] [--mix 45,45,10] [--per 4] [--out out/d.bin]
// Plays games with the real engine: a share Hard v Hard, a share Expert's base policy (hoarding Hard, the playout
// policy of its own seat) v Hard, a share a real Expert (b16) v Hard. From each game it takes `per` turn-start
// positions at random and writes each one from EVERY seat's side (seat view only: rivals' hands and tickets are
// never read), labelled with who won. A record = 16-byte header (uint32: game id, players | viewer << 4 | kind << 8,
// turn number, slots) + float16 body:
//   win share per seat (slots, viewer first then the seats after it) | global numbers (NG) | per seat raw + derived
//   numbers (slots x (NR + ND), seat view) | hand-evaluator points per seat, full information (slots) | route owner
//   (maxR: 0 free, 1 + relative seat) | the viewer's tickets (12 slots, ticket index, -1 none) | per seat derived
//   numbers with full information (slots x ND)
// Writes <out> and <out without .bin>.json (layout). Same seed + game ids = same records on any machine.
'use strict';
const fs = require('fs');
const path = require('path');
const T = require('../js/engine.js');
const AI = require('../js/ai.js');
const EX = require('../js/expert.js');
const EV = require('../js/expert-eval.js');
const { loadMap } = require('./sim.js');

const MAXR = 128, TIX = 12, HEADB = 16;
function mulberry(a) { a = a >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const seatToMove = s => s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn;
const turnStart = s => s.phase === 'main' && s.drew === 0 && !s.pendingTunnel && !s.players[s.turn].pending;

function layout(P) {
  const L = { P, NG: EV.NG, NR: EV.NR, ND: EV.ND, MAXR, ntix: TIX, headBytes: HEADB };
  let o = 0;
  L.win = o; o += P; L.g = o; o += EV.NG; L.f = o; o += P * (EV.NR + EV.ND); L.est = o; o += P;
  L.own = o; o += MAXR; L.tix = o; o += TIX; L.fd = o; o += P * EV.ND;
  L.nf16 = o; L.recBytes = HEADB + 2 * o;
  return L;
}

// one record of position s from `viewer`'s side; win = final share per absolute seat
function record(L, s, viewer, gid, kind, win, map) {
  const n = s.players.length, buf = Buffer.alloc(L.recBytes);
  const h = new Uint32Array(buf.buffer, buf.byteOffset, 4);
  h[0] = gid; h[1] = n | (viewer << 4) | (kind << 8); h[2] = s.turnNo || 0; h[3] = L.P;
  const b = new Float16Array(buf.buffer, buf.byteOffset + HEADB, L.nf16);
  const v = T.view(s, viewer);
  const F = EV.features(v, viewer, false), FF = EV.features(s, viewer, true);
  const rel = j => (viewer + j) % n;
  for (let j = 0; j < n; j++) b[L.win + j] = win[rel(j)];
  b.set(F.g, L.g);
  for (let j = 0; j < n; j++) {
    b.set(F.f[rel(j)], L.f + j * (L.NR + L.ND));
    b[L.est + j] = FF.est[rel(j)] / 100;
    b.set(FF.f[rel(j)].subarray(L.NR), L.fd + j * L.ND);
  }
  map.routes.forEach((r, i) => { const o = s.owner[r.id]; b[L.own + i] = o == null ? 0 : 1 + ((o - viewer + n) % n); });
  const tk = s.players[viewer].tickets;
  for (let k = 0; k < TIX; k++) b[L.tix + k] = k < tk.length ? tk[k] : -1;
  return buf;
}

function parse(argv) {
  const o = { from: 0, to: 100, seed: 7001, map: 'usa', players: 2, mix: [45, 45, 10], per: 4, out: 'out/d.bin', budget: 16 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], nx = () => argv[++i];
    if (a === '--from') o.from = +nx(); else if (a === '--to') o.to = +nx(); else if (a === '--seed') o.seed = +nx();
    else if (a === '--map') o.map = nx(); else if (a === '--players') o.players = +nx(); else if (a === '--per') o.per = +nx();
    else if (a === '--mix') o.mix = nx().split(',').map(Number); else if (a === '--out') o.out = nx(); else if (a === '--budget') o.budget = +nx();
  }
  return o;
}

function main() {
  const o = parse(process.argv.slice(2));
  const map = loadMap(o.map), L = layout(o.players);
  const base = EX.withKnobs('b0'), expert = EX.withKnobs('b' + o.budget);
  const tot = o.mix.reduce((a, b) => a + b, 0);
  const out = fs.openSync(o.out, 'w');
  let recs = 0; const t0 = Date.now(); const kinds = [0, 0, 0];
  for (let g = o.from; g < o.to; g++) {
    const rnd = mulberry(o.seed * 1000003 + g);
    const x = rnd() * tot, kind = x < o.mix[0] ? 0 : x < o.mix[0] + o.mix[1] ? 1 : 2;
    kinds[kind]++;
    const n = o.players, special = Math.floor(rnd() * n);
    const pol = Array.from({ length: n }, (_, i) => (kind === 0 || i !== special ? null : kind === 1 ? base : expert));
    let s = T.newGame(map, { seed: (o.seed * 7919 + g * 31) >>> 0 || 1, seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
    const pos = [];
    let steps = 0;
    while (s.phase !== 'over') {
      if (++steps > 6000) throw new Error('stuck ' + g);
      if (turnStart(s)) pos.push(T.clone(s));
      const p = seatToMove(s), v = T.view(s, p);
      const a = pol[p] ? pol[p].choose(v, p, 'expert', rnd) : AI.choose(v, p, 'hard', rnd);
      s = T.apply(s, a); s.log.length = 0;
    }
    const res = s.result, tied = res.tied || [res.winner];
    const win = Array(n).fill(0); for (const k of tied) win[k] = 1 / tied.length;
    // `per` positions spread over the game (one random pick in each equal slice), each from every seat
    for (let k = 0; k < o.per && pos.length; k++) {
      const a = Math.floor(k * pos.length / o.per), b = Math.max(a + 1, Math.floor((k + 1) * pos.length / o.per));
      const st = pos[a + Math.floor(rnd() * (b - a))];
      st.log = [];
      for (let viewer = 0; viewer < n; viewer++) { fs.writeSync(out, record(L, st, viewer, g, kind, win, map)); recs++; }
    }
    if ((g - o.from) % 200 === 199) console.log(`game ${g + 1}/${o.to} records ${recs} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  fs.closeSync(out);
  const meta = Object.assign({ kind: 'ttr-netdata', version: 1, map: o.map, deck: map.ticketDecks[0].id, players: o.players, seed: o.seed, from: o.from, to: o.to, mix: o.mix, per: o.per, budget: o.budget, records: recs, kinds, routes: map.routes.length, tickets: T.deckFor(map, { deckId: map.ticketDecks[0].id }).tickets.length, seconds: (Date.now() - t0) / 1000 }, layout(o.players));
  fs.writeFileSync(o.out.replace(/\.bin$/, '') + '.json', JSON.stringify(meta, null, 1));
  console.log(JSON.stringify({ records: recs, kinds, seconds: meta.seconds }));
}

module.exports = { layout, record };
if (require.main === module) main();
