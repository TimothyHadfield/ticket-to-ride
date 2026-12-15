// Arena: how strong is one computer against others? Plays whole games with the real engine, seeded and repeatable.
//   node tests/arena.js [games] [--map usa] [--deck id] [--players n] [--cand spec] [--base spec] [--table spec,...]
//                       [--seed n] [--procs n] [--options json] [--range from to] [--json out.json]
//   node tests/arena.js 400                                   today's Hard (js/ai.js) vs frozen Hard (tests/baseline-ai.js), USA 2p
//   node tests/arena.js 400 --cand tests/baseline-ai.js:hard  frozen vs frozen: must come out at the fair share
//   node tests/arena.js 400 --map europe --players 3          one new seat vs two frozen Hard
//   node tests/arena.js 200 --table "js/expert.js:expert:b48,tests/baseline-ai.js:hard"
//   node tests/arena.js 400 --table "tests/bots/hoard.js:hard,tests/baseline-ai.js:hard*2"   mixed table, `spec*k` repeats
//   node tests/arena.js 4000 --cand js/expert.js:expert --range 0 1000 --json part.json   games 0..999 only (an Actions job)
// spec = file:level[:knobs] (knobs go to modules with withKnobs, e.g. js/expert.js:expert:b48/s0/neutral).
// Table entry 0 is the candidate. Each deal (seed) is played once per rotation of the table (entry j sits in seat
// (j + g) % players), so seats are shared out exactly. Wins come from the engine's own result (`tied` after every
// tie-break; a shared win counts 1/k to each). Prints the candidate's win rate with a 95% Wilson interval, the fair
// share, points, ms per decision, and every entry's win rate. --json writes raw sums + the report; tests/arena-merge.js
// sums several of them and recomputes the intervals.
'use strict';
const path = require('path');
const os = require('os');
const fs = require('fs');
const { fork, execSync } = require('child_process');
const T = require('../js/engine.js');

function mulberry(a) { a = a >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const root = path.join(__dirname, '..');
function spec(s) {
  const [f, l, k] = s.split(':'); let ai = require(path.resolve(root, f));
  if (ai.withKnobs) ai = ai.withKnobs(k || '');
  return { file: f, level: l || 'hard', ai, tag: tagOf(f, l || 'hard', ai) };
}
// build tag per table entry (plan, Tracking 1): which computer, which version / knobs
function tagOf(f, l, ai) {
  if (typeof ai.tag === 'function') return ai.tag();
  if (ai.bot) return ai.bot + '@2026-12';
  if (/baseline-ai\.js$/.test(f)) return l + '@2026-12-frozen';
  if (/js[\\/]ai\.js$/.test(f)) return l + '@main';
  return l + '@' + path.basename(f, '.js');
}
const MAXPROCS = 32;
function expand(list) {
  const out = [];
  for (const x of list.split(',').map(s => s.trim()).filter(Boolean)) { const m = x.match(/^(.*)\*(\d+)$/); if (m) for (let i = 0; i < +m[2]; i++) out.push(m[1]); else out.push(x); }
  return out;
}

function parse(argv) {
  const o = { games: 200, map: 'usa', deck: null, n: 2, cand: 'js/ai.js:hard', base: 'tests/baseline-ai.js:hard', seed: 1, procs: 1, options: {}, range: null, table: null, json: null, child: false };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cand') o.cand = argv[++i]; else if (a === '--base') o.base = argv[++i];
    else if (a === '--map') o.map = argv[++i]; else if (a === '--deck') o.deck = argv[++i] || null;
    else if (a === '--players') o.n = +argv[++i];
    else if (a === '--seed') o.seed = +argv[++i]; else if (a === '--procs') o.procs = Math.max(1, Math.min(MAXPROCS, +argv[++i] || 1));
    else if (a === '--options') o.options = JSON.parse(argv[++i]); else if (a === '--range') { o.range = [+argv[++i], +argv[++i]]; }
    else if (a === '--table') o.table = expand(argv[++i]); else if (a === '--json') o.json = argv[++i]; else if (a === '--child') o.child = true;
    else pos.push(a);
  }
  if (pos[0]) o.games = +pos[0];
  if (o.table) { o.n = o.table.length; o.cand = o.table[0]; } else o.table = [o.cand].concat(Array(o.n - 1).fill(o.base));
  if (o.n < 2 || o.n > 5) throw new Error('players must be 2 to 5');
  o.games = Math.ceil(o.games / o.n) * o.n; // whole rotations only
  if (o.range && (o.range[0] % o.n || (o.range[1] % o.n && o.range[1] !== o.games) || o.range[0] >= o.range[1])) throw new Error('--range must start on a whole rotation (multiple of ' + o.n + ')');
  return o;
}

function loadMap(id) { return T.register(require(path.join(root, 'maps', id + '.json'))); }
function loadTable(o) { const cache = {}; return o.table.map(s => cache[s] || (cache[s] = spec(s))); }

// one game: entry j of the table in seat (j + g) % n
function playOne(o, Tb, g, map) {
  const n = o.n, rot = g % n, seed = (o.seed * 100003 + Math.floor(g / n)) >>> 0 || 1;
  const entryAt = Array.from({ length: n }, (_, s) => (s - rot + n) % n), seatOf = j => (j + rot) % n, seat = seatOf(0);
  let st = T.newGame(map, { seed, deckId: o.deck || undefined, options: Object.assign({}, o.options), seats: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: Tb[entryAt[i]].level })) });
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5));
  const memory = new Map();
  const ctx = Array.from({ length: n }, (_, i) => ({ entry: entryAt[i], seats: entryAt.slice(), memory }));
  let moves = 0, ms = 0, dec = 0, slow = 0; const times = [];
  while (st.phase !== 'over') {
    const p = st.phase === 'setup' ? st.players.findIndex(q => q.pending) : st.turn;
    const e = Tb[entryAt[p]];
    const t0 = process.hrtime.bigint();
    const a = e.ai.choose(T.view(st, p), p, e.level, rngs[p], ctx[p]);
    if (p === seat) { const d = Number(process.hrtime.bigint() - t0) / 1e6; ms += d; dec++; if (d > slow) slow = d; times.push(d); }
    st = T.apply(st, a);
    st.log.length = 0;
    if (++moves > 6000) throw new Error('stuck in game ' + g + ' at ' + st.phase + ' ' + JSON.stringify(a));
  }
  const res = st.result, tied = res.tied || [res.winner];
  const tot = res.rows.map(r => r.total);
  const share = Array(n).fill(0); for (const s of tied) share[entryAt[s]] = 1 / tied.length;
  return {
    win: share[0], seat, tied: tied.length > 1 ? 1 : 0, pts: tot[seat], other: (tot.reduce((a, b) => a + b, 0) - tot[seat]) / (n - 1),
    ms, dec, slow, times, entryShare: share, entryPts: Array.from({ length: n }, (_, j) => tot[seatOf(j)]), seatShare: tied.reduce((a, s) => { a[s] += 1 / tied.length; return a; }, Array(n).fill(0)),
  };
}

function blank(n) { return { games: 0, wins: 0, ties: 0, pts: 0, other: 0, ms: 0, dec: 0, slow: 0, bySeat: Array.from({ length: n }, () => [0, 0]), entryWins: Array(n).fill(0), entryPts: Array(n).fill(0), seatWins: Array(n).fill(0), hist: Array(HB.length + 1).fill(0) }; }
const HB = [10, 25, 50, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000]; // ms/decision histogram bounds (p95 across jobs)
function add(r, x) {
  for (const k of ['games', 'wins', 'ties', 'pts', 'other', 'ms', 'dec']) r[k] += x[k] || 0;
  r.slow = Math.max(r.slow, x.slow || 0);
  x.bySeat.forEach((s, i) => { r.bySeat[i][0] += s[0]; r.bySeat[i][1] += s[1]; });
  for (const k of ['entryWins', 'entryPts', 'seatWins', 'hist']) (x[k] || []).forEach((v, i) => { r[k][i] += v; });
  return r;
}
function runRange(o, from, to) {
  const map = loadMap(o.map), Tb = loadTable(o), r = blank(o.n);
  for (let g = from; g < to; g++) {
    const x = playOne(o, Tb, g, map);
    r.games++; r.wins += x.win; r.ties += x.tied; r.pts += x.pts; r.other += x.other; r.ms += x.ms; r.dec += x.dec; r.slow = Math.max(r.slow, x.slow);
    r.bySeat[x.seat][0] += x.win; r.bySeat[x.seat][1]++;
    x.entryShare.forEach((v, j) => { r.entryWins[j] += v; }); x.entryPts.forEach((v, j) => { r.entryPts[j] += v; }); x.seatShare.forEach((v, s) => { r.seatWins[s] += v; });
    for (const d of x.times) { let b = HB.findIndex(u => d <= u); if (b < 0) b = HB.length; r.hist[b]++; }
  }
  return r;
}
function wilson(w, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
function p95(hist) { const tot = hist.reduce((a, b) => a + b, 0); let acc = 0; for (let i = 0; i < hist.length; i++) { acc += hist[i]; if (acc >= 0.95 * tot) return i < HB.length ? '<= ' + HB[i] + ' ms' : '> ' + HB[HB.length - 1] + ' ms'; } return '-'; }
function report(o, r) {
  const [lo, hi] = wilson(r.wins, r.games), pc = x => (x * 100).toFixed(1) + '%';
  const same = o.table.slice(1).every(s => s === o.table[1]);
  const out = {
    map: o.map + (o.deck ? '/' + o.deck : ''), table: same && o.n > 1 ? `${o.table[0]} vs ${o.n - 1} x ${o.table[1]}` : o.table.join(' | '), players: o.n, games: r.games, wins: +r.wins.toFixed(2),
    winRate: pc(r.wins / r.games), interval95: pc(lo) + ' to ' + pc(hi), fairShare: pc(1 / o.n), sharedWins: r.ties,
    avgPoints: +(r.pts / r.games).toFixed(1), avgPointsOthers: +(r.other / r.games).toFixed(1),
    bySeat: r.bySeat.map(s => pc(s[0] / Math.max(1, s[1]))).join(' '),
    msPerDecision: +(r.ms / Math.max(1, r.dec)).toFixed(2), p95Decision: p95(r.hist), slowestDecisionMs: +r.slow.toFixed(1),
  };
  out.entries = o.table.map((s, j) => { const [a, b] = wilson(r.entryWins[j], r.games); return { entry: j, spec: s, wins: +r.entryWins[j].toFixed(2), winRate: pc(r.entryWins[j] / r.games), interval95: pc(a) + ' to ' + pc(b), avgPoints: +(r.entryPts[j] / r.games).toFixed(1) }; });
  out.winsBySeat = r.seatWins.map(w => pc(w / r.games)).join(' ');
  return out;
}
function commitOf() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return 'unknown'; }
}
function toJson(o, r, seconds, procs) {
  const from = o.range ? o.range[0] : 0, to = o.range ? o.range[1] : o.games;
  return {
    kind: 'ttr-arena', version: 1, commit: commitOf(), date: new Date().toISOString(),
    map: o.map, deck: o.deck, table: o.table, tags: loadTable(o).map(x => x.tag), players: o.n, options: o.options, seed: o.seed, totalGames: o.games, gameRange: [from, to],
    deals: [(o.seed * 100003 + Math.floor(from / o.n)) >>> 0, (o.seed * 100003 + Math.floor((to - 1) / o.n)) >>> 0],
    procs, seconds: +seconds.toFixed(1), gamesPerSec: +(r.games / seconds).toFixed(3), gamesPerSecPerProc: +(r.games / seconds / procs).toFixed(3),
    host: { platform: process.platform, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model, node: process.version, runner: !!process.env.GITHUB_ACTIONS },
    raw: r, report: report(o, r),
  };
}
async function run(o) {
  const from = o.range ? o.range[0] : 0, to = o.range ? o.range[1] : o.games;
  const rot = Math.ceil((to - from) / o.n), k = Math.max(1, Math.min(o.procs, rot));
  if (k < 2) return runRange(o, from, to);
  const per = Math.ceil(rot / k) * o.n, parts = [];
  for (let a = from; a < to; a += per) parts.push([a, Math.min(to, a + per)]);
  const argv = process.argv.slice(2), args = [];
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--range') { i += 2; continue; } if (argv[i] === '--json' || argv[i] === '--procs') { i++; continue; } if (argv[i] === '--child') continue; args.push(argv[i]); }
  const rs = await Promise.all(parts.map(([a, b]) => new Promise((res, rej) => {
    const ch = fork(__filename, args.concat(['--range', String(a), String(b), '--procs', '1', '--child']));
    ch.on('message', res); ch.on('error', rej); ch.on('exit', c => { if (c) rej(new Error('worker exit ' + c)); });
  })));
  return rs.reduce((acc, x) => add(acc, x), blank(o.n));
}

module.exports = { parse, playOne, runRange, run, wilson, report, spec, mulberry, add, blank, toJson, expand, commitOf, loadMap, HB };
if (require.main === module) {
  const o = parse(process.argv.slice(2));
  if (o.child && process.send) process.send(runRange(o, o.range[0], o.range[1]));
  else {
    const t0 = Date.now();
    run(o).then(r => {
      const sec = (Date.now() - t0) / 1000, procs = Math.max(1, Math.min(o.procs, Math.ceil((o.range ? o.range[1] - o.range[0] : o.games) / o.n)));
      if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(toJson(o, r, sec, procs), null, 1)); }
      console.log(JSON.stringify(report(o, r), null, 1));
      console.log('took ' + sec.toFixed(1) + ' s' + (o.range ? ' (games ' + o.range[0] + ' to ' + o.range[1] + ')' : '') + (o.json ? ', wrote ' + o.json : ''));
    }).catch(e => { console.error(e); process.exit(1); });
  }
}
