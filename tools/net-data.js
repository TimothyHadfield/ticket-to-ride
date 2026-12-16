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
//   numbers with full information (slots x ND) | [version 2] the search's own value per seat (slots, NaN = none)
// Writes <out> and <out without .bin>.json (layout). Same seed + game ids = same records on any machine.
// Phase 3 (self-play league, Expert Iteration; docs/expert-computer-plan.md):
//   --league "spec@w,spec@w,..." --latest spec   one seat of every game plays `latest` (default the shipped Expert),
//   every other seat is drawn from the league list (spec = arena table entry, e.g. js/expert.js:expert:b48/c0).
//   Kind 3. At every turn start where a seat playing `latest` moves, its search's value of the move it chose
//   (verified: the mean of its full playouts; kept at once: the mean of the base move's screened playouts) is kept
//   as "q" for that position (2 players: the rival's q = 1 - q).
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
  L.own = o; o += MAXR; L.tix = o; o += TIX; L.fd = o; o += P * EV.ND; L.q = o; o += P;
  L.nf16 = o; L.recBytes = HEADB + 2 * o;
  return L;
}

// one record of position s from `viewer`'s side; win = final share per absolute seat; q = search value per absolute
// seat (NaN = none) or null
function record(L, s, viewer, gid, kind, win, map, q) {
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
  for (let j = 0; j < n; j++) b[L.q + j] = q ? q[rel(j)] : NaN;
  return buf;
}

function parse(argv) {
  const o = { from: 0, to: 100, seed: 7001, map: 'usa', players: 2, mix: [45, 45, 10], per: 4, out: 'out/d.bin', budget: '16', league: '', latest: 'js/expert.js:expert' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], nx = () => argv[++i];
    if (a === '--from') o.from = +nx(); else if (a === '--to') o.to = +nx(); else if (a === '--seed') o.seed = +nx();
    else if (a === '--map') o.map = nx(); else if (a === '--players') o.players = +nx(); else if (a === '--per') o.per = +nx();
    else if (a === '--mix') o.mix = nx().split(',').map(Number); else if (a === '--out') o.out = nx(); else if (a === '--budget') o.budget = nx();
    else if (a === '--league') o.league = nx(); else if (a === '--latest') o.latest = nx(); else if (a === '--maxSec') o.maxSec = +nx();
  }
  return o;
}

// "spec@w,spec@w" -> [{ spec, w }]
function leagueOf(s) {
  return String(s || '').split(',').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(.*)@([\d.]+)$/); return m ? { spec: m[1], w: +m[2] } : { spec: x, w: 1 }; });
}
// spec "file:level[:knobs]" -> { level, ai, stats } (same as tests/arena.js)
const loaded = {};
function entry(sp) {
  if (loaded[sp]) return loaded[sp];
  const [f, l, k] = sp.split(':');
  let ai = require(path.resolve(__dirname, '..', f));
  if (ai.withKnobs) ai = ai.withKnobs(k || '');
  return (loaded[sp] = { spec: sp, level: l || 'hard', ai });
}
// the search value of the move just chosen, from the mover's side (NaN: no search ran)
function searchValue(st) {
  if (!st) return NaN;
  if (typeof st.value === 'number' && isFinite(st.value)) return st.value;
  if (st.screen && st.screen.length && isFinite(st.screen[0]) && st.screen[0] >= 0) return st.screen[0];
  return NaN;
}

function main() {
  const o = parse(process.argv.slice(2));
  const map = loadMap(o.map), L = layout(o.players);
  // --budget: a number (b<N>) or a whole knob string
  const base = EX.withKnobs('b0'), expert = EX.withKnobs(/^\d+$/.test(o.budget) ? 'b' + o.budget : o.budget);
  const league = o.league ? leagueOf(o.league) : null, ltot = league ? league.reduce((a, x) => a + x.w, 0) : 0;
  const tot = o.mix.reduce((a, b) => a + b, 0);
  const out = fs.openSync(o.out, 'w');
  let recs = 0, qrecs = 0; const t0 = Date.now(); const kinds = [0, 0, 0, 0]; const picks = {};
  let to = o.to;
  for (let g = o.from; g < o.to; g++) {
    // a time limit (Actions jobs stop at 6 h and lose everything): stop between games, keep what was played
    if (o.maxSec && (Date.now() - t0) / 1000 > o.maxSec) { to = g; console.log('time limit: stopped at game ' + g); break; }
    const rnd = mulberry(o.seed * 1000003 + g);
    const n = o.players;
    let pol, kind;
    if (league) {
      kind = 3;
      const special = Math.floor(rnd() * n);
      pol = Array.from({ length: n }, (_, i) => {
        if (i === special) return Object.assign({ latest: true }, entry(o.latest));
        let x = rnd() * ltot; let e = league[league.length - 1];
        for (const c of league) { if (x < c.w) { e = c; break; } x -= c.w; }
        picks[e.spec] = (picks[e.spec] || 0) + 1;
        return Object.assign({ latest: e.spec === o.latest }, entry(e.spec));
      });
    } else {
      const x = rnd() * tot; kind = x < o.mix[0] ? 0 : x < o.mix[0] + o.mix[1] ? 1 : 2;
      const special = Math.floor(rnd() * n);
      pol = Array.from({ length: n }, (_, i) => (kind === 0 || i !== special ? null : { level: 'expert', ai: kind === 1 ? base : expert }));
    }
    kinds[kind]++;
    let s = T.newGame(map, { seed: (o.seed * 7919 + g * 31) >>> 0 || 1, seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: pol[i] ? pol[i].level : 'hard' })) });
    const rngs = Array.from({ length: n }, (_, i) => mulberry((o.seed * 31 + g * 7919 + i * 104729) >>> 0));
    const pos = [];
    let steps = 0;
    while (s.phase !== 'over') {
      if (++steps > 6000) throw new Error('stuck ' + g);
      const p = seatToMove(s), v = T.view(s, p);
      const ts = turnStart(s), here = ts ? { s: T.clone(s), q: null } : null;
      if (here) pos.push(here);
      let a;
      if (league) {
        a = pol[p].ai.choose(v, p, pol[p].level, rngs[p], {});
        if (here && pol[p].latest && pol[p].ai.stats) {
          const qv = searchValue(pol[p].ai.stats());
          if (isFinite(qv)) { here.q = Array(n).fill(NaN); here.q[p] = qv; if (n === 2) here.q[1 - p] = 1 - qv; }
        }
      } else a = pol[p] ? pol[p].ai.choose(v, p, 'expert', rnd) : AI.choose(v, p, 'hard', rnd);
      s = T.apply(s, a); s.log.length = 0;
    }
    const res = s.result, tied = res.tied || [res.winner];
    const win = Array(n).fill(0); for (const k of tied) win[k] = 1 / tied.length;
    // `per` positions spread over the game (one random pick in each equal slice), each from every seat
    for (let k = 0; k < o.per && pos.length; k++) {
      const a = Math.floor(k * pos.length / o.per), b = Math.max(a + 1, Math.floor((k + 1) * pos.length / o.per));
      const h = pos[a + Math.floor(rnd() * (b - a))], st = h.s;
      st.log = [];
      for (let viewer = 0; viewer < n; viewer++) { fs.writeSync(out, record(L, st, viewer, g, kind, win, map, h.q)); recs++; if (h.q) qrecs++; }
    }
    if ((g - o.from) % 200 === 199 || (league && (g - o.from) % 20 === 19)) console.log(`game ${g + 1}/${o.to} records ${recs} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  fs.closeSync(out);
  const meta = Object.assign({ kind: 'ttr-netdata', version: 2, map: o.map, deck: map.ticketDecks[0].id, players: o.players, seed: o.seed, from: o.from, to, mix: league ? null : o.mix, league, latest: league ? o.latest : null, picks, per: o.per, budget: o.budget, records: recs, qRecords: qrecs, kinds, routes: map.routes.length, tickets: T.deckFor(map, { deckId: map.ticketDecks[0].id }).tickets.length, seconds: (Date.now() - t0) / 1000 }, layout(o.players));
  fs.writeFileSync(o.out.replace(/\.bin$/, '') + '.json', JSON.stringify(meta, null, 1));
  console.log(JSON.stringify({ records: recs, kinds, seconds: meta.seconds }));
}

module.exports = { layout, record };
if (require.main === module) main();
