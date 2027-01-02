// DeepTTR's small network against our computers, by our rules (docs/deepttr-plan.md). <maps> = its data/maps/usa folder,
// or - to do without. It plays through js/deepttr.js, the code of the page.
//   node tests/deepttr-arena.js mirror <maps> <mirror program> <games>     our bridge against its own engine, whole games
//   node tests/deepttr-arena.js leak <maps> <games>                        hidden cards never reach the network; 3 planted peeks
//   node tests/deepttr-arena.js play <maps> <rival> <players> <deals> <seed> <part> <parts> <out.json>
//        rival = expert | hard | self; each deal is played once with DeepTTR in every seat, rivals in all the others
//   node tests/deepttr-arena.js sum <label> <z> <parts.json...>            one result; refuses a missing or doubled deal
//   node tests/deepttr-arena.js sheet <games> <out.json>                   whole games of the network against itself, as moves
//   node tests/deepttr-arena.js same <sheet.json>                          how often the network in use picks the sheet's move
// Which network: DEEPTTR_NET=shipped the files in js/deepttr/ (or DEEPTTR_DIR), fake = made-up numbers to try the script
// out, otherwise the original through Python (tests/deepttr-net.py).
'use strict';
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const T = require('../js/engine.js');
const BR = require('./deepttr-bridge.js');
const { spec, mulberry } = require('./arena.js');

const root = path.join(__dirname, '..');
const map = T.register(require(path.join(root, 'maps', 'usa.json')));
const readMaps = d => d === '-' ? BR.boardOf(map) : BR.board(JSON.parse(fs.readFileSync(path.join(d, 'routes.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(d, 'tickets.json'), 'utf8')), map);

// ---------------------------------------------------------------- helper processes
function program(cmd, args) {
  const ch = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  let got = Buffer.alloc(0), want = null, dead = null;
  const look = () => {
    if (!want) return;
    const at = want.size ? (got.length >= want.size ? want.size : -1) : got.indexOf(10) + 1 || -1;
    if (at < 0) { if (dead) { const w = want; want = null; w.no(new Error(dead)); } return; }
    const out = got.subarray(0, at); got = got.subarray(at); const w = want; want = null; w.yes(out);
  };
  ch.stdout.on('data', b => { got = got.length ? Buffer.concat([got, b]) : b; look(); });
  ch.on('error', e => { dead = String(e); look(); });
  ch.on('exit', c => { dead = cmd + ' stopped, code ' + c; look(); });
  ch.stdin.on('error', () => {});
  const ask = (msg, size) => new Promise((yes, no) => { want = { size, yes, no }; if (msg) ch.stdin.write(msg); look(); });
  return { ask, stop: () => ch.stdin.end() };
}
async function network() {
  if (process.env.DEEPTTR_NET === 'fake') return { stop() {}, logits: async (o, legal) => { let h = 7; for (const x of o.global) h = Math.imul(h ^ Math.round(x * 1e4), 16777619); const r = mulberry(h >>> 0); return Float32Array.from({ length: 422 }, r); } };
  if (process.env.DEEPTTR_NET === 'shipped') {
    const d = path.resolve(process.env.DEEPTTR_DIR || path.join(root, 'js/deepttr')), x = await BR.D.open(fs.readFileSync(path.join(d, 'net.wasm')), fs.readFileSync(path.join(d, 'net.bin')));
    return { stop() {}, logits: async o => x.logits(o), memory: x.memory };
  }
  const p = program(process.env.PYTHON || 'python3', [path.join(__dirname, 'deepttr-net.py')]);
  await p.ask(null, 3);
  return { stop: p.stop, logits: async (o, legal) => { const b = Buffer.from(await p.ask(BR.pack(o, legal), 422 * 4)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 1688)); } };
}

// ---------------------------------------------------------------- one game with the public record kept
const names = n => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' }));
function deal(n, seed) { return T.newGame(map, { seed, seats: names(n) }); }
function start(st) { BR.D.start(st); st.log.length = 0; return T.clone(st.pub); }
function advance(B, K, st, a) {
  const s2 = BR.D.step(st, a);
  Object.assign(K, T.clone(s2.pub));
  s2.log.length = 0;
  return s2;
}
function seatOf(st) { // the opening goes round from the first player, as in its engine
  if (st.phase !== 'setup') return st.turn;
  const n = st.players.length;
  for (let i = 0; i < n; i++) { const q = (st.firstPlayer + i) % n; if (st.players[q].pending) return q; }
}
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];

// ---------------------------------------------------------------- mirror: our bridge against its own engine
async function mirror(maps, bin, games) {
  const B = readMaps(maps), P = program(bin, []), hard = spec('js/ai.js:hard').ai;
  const ask = async q => { const r = JSON.parse(String(await P.ask(JSON.stringify(q) + '\n'))); if (r.error) throw new Error(r.error); return r; };
  const C = { games: 0, whole: 0, emptyPlace: 0, positions: 0, same: 0, legalSame: 0, scores: 0, shuffles: 0, wipes: 0, byPlayers: {} }, bad = [];
  let planted = 0, plantedSeen = 0;
  for (let g = 0; g < games && bad.length < 10; g++) {
    const n = 2 + g % 4, rnd = mulberry(9000 + g), wild = [0, 0.15, 0.4][g % 3];
    let st = deal(n, 77000 + g);
    const w = BR.wipesIn(st.log), K = start(st);
    await ask({ new: {
      n, first: st.firstPlayer, hands: st.players.map(p => BR.COL.map(c => p.hand[c])), dealt: st.players.map(p => p.pending.tickets.map(t => B.ticketOf[t])),
      face_up: st.faceUp.map(c => BR.CI[c]), deck: st.trainDeck.map(c => BR.CI[c]), discard: st.discard.map(c => BR.CI[c]),
      ticket_deck: st.ticketDeck.slice().reverse().map(t => B.ticketOf[t]), rng: st.rng >>> 0, wipes: w,
    } });
    C.games++; C.wipes += w; C.byPlayers[n] = (C.byPlayers[n] || 0) + 1;
    let steps = 0, cut = false;
    while (st.phase !== 'over') {
      const q = seatOf(st), v = T.view(st, q), mine = BR.encode(B, K, v, q), its = await ask({ obs: q });
      C.positions++;
      const d = BR.differs(mine, its);
      if (!d) C.same++; else { bad.push(`game ${g} (${n} players) step ${steps}: ${d}`); cut = true; break; }
      const legal = BR.legalMoves(B, v, q);
      if (legal.length === its.legal.reduce((a, b) => a + b, 0) && legal.every(m => its.legal[m])) C.legalSame++;
      // planted mistakes in the record: the comparison must notice each of them
      if (steps === 30) for (const spoil of [k => { k.blind[q]++; }, k => { k.events[k.events.length - 1][0] ^= 1; }, k => { const r = Object.keys(k.turnOf)[0]; if (r) k.turnOf[r]++; else k.shuffles++; }]) {
        const k2 = JSON.parse(JSON.stringify(K)); spoil(k2); planted++; if (BR.differs(BR.encode(B, k2, v, q), its)) plantedSeen++;
      }
      let m = legal.length ? pick(rnd, legal) : -1;
      if (legal.length && rnd() >= wild) { const k = BR.toMove(B, v, q, hard.choose(v, q, 'hard', rnd, {})); if (k >= 0) m = k; }
      const before = K.shuffles;
      st = advance(B, K, st, BR.toAction(B, v, q, m));
      C.shuffles += K.shuffles - before;
      const r = await ask({ act: m });
      if (st.faceUp.some(c => !c) || r.row.includes(9)) { C.emptyPlace++; cut = true; break; } // the one known difference in rules
      const state = [st.phase === 'over', st.faceUp.map(c => BR.CI[c]), st.trainDeck.length, st.players.map(p => BR.COL.map(c => p.hand[c]))];
      const other = [r.over, r.row, r.deck, r.hands];
      if (JSON.stringify(state) !== JSON.stringify(other)) { bad.push(`game ${g} step ${steps} after move ${m}: ours ${JSON.stringify(state)} its ${JSON.stringify(other)}`); cut = true; break; }
      if (++steps > 4000) throw new Error('game too long');
    }
    if (cut) continue;
    C.whole++;
    const e = await ask({ end: 1 }), tot = st.result.rows.map(r => r.total);
    if (JSON.stringify(e.total) === JSON.stringify(tot) && JSON.stringify(e.winners) === JSON.stringify(st.result.tied.slice().sort())) C.scores++;
    else bad.push(`game ${g}: score ours ${tot} its ${e.total}, winners ours ${st.result.tied} its ${e.winners}`);
  }
  P.stop();
  console.log('MIRROR ' + JSON.stringify(C));
  console.log(`MIRROR planted mistakes noticed: ${plantedSeen} of ${planted}`);
  bad.forEach(b => console.log('MIRROR DIFFERENT ' + b));
  if (bad.length || plantedSeen !== planted || C.same !== C.positions || C.legalSame !== C.positions || C.scores !== C.whole || C.whole < games / 2) { console.log('MIRROR FAILED'); process.exitCode = 1; } else console.log('MIRROR OK');
}

// ---------------------------------------------------------------- leak: the same table with everything hidden re-dealt
function shuffled(rnd, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function redeal(st, seat, rnd) {
  const s = T.clone(st), cards = s.trainDeck.slice(), tix = s.ticketDeck.slice(), others = s.players.filter((p, i) => i !== seat);
  for (const p of others) { for (const c of BR.COL) for (let k = 0; k < p.hand[c]; k++) cards.push(c); tix.push(...p.tickets, ...(p.pending ? p.pending.tickets : [])); }
  const c2 = shuffled(rnd, cards), t2 = shuffled(rnd, tix);
  for (const p of others) {
    const k = T.handSize(p.hand); p.hand = T.emptyHand(); for (const c of c2.splice(0, k)) p.hand[c]++;
    p.tickets = t2.splice(0, p.tickets.length); if (p.pending) p.pending.tickets = t2.splice(0, p.pending.tickets.length);
  }
  s.trainDeck = c2; s.ticketDeck = t2; s.rng = Math.floor(rnd() * 2 ** 31);
  return s;
}
function leak(maps, games) {
  const B = readMaps(maps), hard = spec('js/ai.js:hard').ai, seen = { hand: 0, tickets: 0, deck: 0 };
  let positions = 0, same = 0, first = null;
  for (let g = 0; g < games; g++) {
    const n = 2 + g % 4, rnd = mulberry(500 + g), eye = g % n;
    let st = deal(n, 88000 + g);
    const K = start(st), K2 = BR.tracker(n, st.firstPlayer); // K2 hears only of re-dealt tables
    K2.events = JSON.parse(JSON.stringify(K.events));
    while (st.phase !== 'over') {
      const q = seatOf(st), v = T.view(st, q);
      if (q === eye) {
        const s2 = redeal(st, q, rnd), a = BR.encode(B, K, v, q), b = BR.encode(B, K2, T.view(s2, q), q), d = BR.differs(a, b);
        positions++;
        if (!d) same++; else if (!first) first = `game ${g}: ${d}`;
        for (const k of Object.keys(seen)) if (BR.differs(BR.encode(B, K, v, q, { [k]: st }), BR.encode(B, K2, T.view(s2, q), q, { [k]: s2 }))) seen[k]++;
      }
      const legal = BR.legalMoves(B, v, q);
      let m = legal.length ? pick(rnd, legal) : -1;
      if (legal.length && rnd() > 0.1) { const k = BR.toMove(B, v, q, hard.choose(v, q, 'hard', rnd, {})); if (k >= 0) m = k; }
      const act = BR.toAction(B, v, q, m), v0 = T.view(redeal(st, eye, rnd), -1), after = T.apply(st, act), v1 = T.view(redeal(after, eye, rnd), -1);
      BR.record(B, K2, BR.publicAct(act, v1), v0, v1);
      st = advance(B, K, st, act);
    }
  }
  console.log(`LEAK ${same} of ${positions} inputs unchanged when everything hidden is dealt again` + (first ? '; first change: ' + first : ''));
  console.log('LEAK planted peeks caught: ' + Object.entries(seen).map(([k, x]) => `${k} ${x} of ${positions}`).join(', '));
  if (same !== positions || Object.values(seen).some(x => x < positions / 2)) { console.log('LEAK FAILED'); process.exitCode = 1; } else console.log('LEAK OK');
}

// ---------------------------------------------------------------- games
async function play(maps, rival, n, deals, seed, part, parts, out) {
  const B = readMaps(maps), net = await network(), R = rival === 'expert' ? spec('js/expert.js:expert') : rival === 'hard' ? spec('tests/baseline-ai.js:hard') : null;
  const time = { net: [0, 0], rival: [0, 0] }, rows = [];
  for (let d = part; d < deals; d += parts) {
    const row = { deal: d, share: [], pts: [], other: [], tied: 0, last: 0 };
    for (let g = 0; g < n; g++) {
      const gs = (seed * 100003 + d) >>> 0 || 1, rngs = Array.from({ length: n }, (_, i) => mulberry(gs * 31 + i * 7919 + 5)), ctx = Array.from({ length: n }, () => ({ memory: new Map() }));
      let st = deal(n, gs), moves = 0;
      const K = start(st);
      while (st.phase !== 'over') {
        const q = seatOf(st), v = T.view(st, q), t0 = process.hrtime.bigint(), isNet = q === g || !R;
        let a;
        if (isNet) {
          const legal = BR.legalMoves(B, v, q);
          a = BR.toAction(B, v, q, legal.length < 2 ? (legal.length ? legal[0] : -1) : BR.firstChoice(await net.logits(BR.encode(B, K, v, q), legal), legal));
        } else a = R.ai.choose(v, q, R.level, rngs[q], ctx[q]);
        const t = time[isNet ? 'net' : 'rival']; t[0] += Number(process.hrtime.bigint() - t0) / 1e6; t[1]++;
        st = advance(B, K, st, a);
        if (++moves > 6000) throw new Error('game does not end');
      }
      const res = st.result, tot = res.rows.map(r => r.total);
      row.share.push(res.tied.includes(g) ? 1 / res.tied.length : 0);
      row.pts.push(tot[g]); row.other.push((tot.reduce((x, y) => x + y, 0) - tot[g]) / (n - 1)); if (res.tied.length > 1) row.tied++;
    }
    rows.push(row);
  }
  net.stop();
  fs.writeFileSync(out, JSON.stringify({ rival, tag: R ? R.tag : 'self', n, deals, seed, part, parts, time, rows }));
}
async function sheet(games, out) {
  const B = readMaps('-'), net = await network(), all = [];
  for (let g = 0; g < games; g++) {
    const n = 2 + g % 4, seed = 99000 + g, moves = []; let st = deal(n, seed);
    const K = start(st);
    while (st.phase !== 'over') {
      const q = seatOf(st), v = T.view(st, q), legal = BR.legalMoves(B, v, q);
      const m = legal.length < 2 ? (legal.length ? legal[0] : -1) : BR.firstChoice(await net.logits(BR.encode(B, K, v, q), legal), legal);
      moves.push(m); st = advance(B, K, st, BR.toAction(B, v, q, m));
    }
    all.push({ n, seed, moves, total: st.result.rows.map(r => r.total) });
  }
  net.stop();
  fs.writeFileSync(out, '[\n' + all.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
  console.log('SHEET ' + games + ' games, ' + all.reduce((a, x) => a + x.moves.length, 0) + ' moves');
}
async function same(file) {
  const B = readMaps('-'), net = await network(), c = { games: 0, asked: 0, same: 0 }, other = [], ms = [];
  for (const [i, x] of JSON.parse(fs.readFileSync(file, 'utf8')).entries()) {
    let st = deal(x.n, x.seed); const K = start(st); c.games++;
    for (const [k, m] of x.moves.entries()) {
      const q = seatOf(st), v = T.view(st, q), legal = BR.legalMoves(B, v, q);
      if (legal.length > 1) {
        const t = performance.now(), l = await net.logits(BR.encode(B, K, v, q), legal), mine = BR.firstChoice(l, legal); ms.push(performance.now() - t); c.asked++;
        if (mine === m) c.same++; else other.push([i, k, m, mine, +(l[mine] - l[m]).toFixed(3)]);
      }
      st = advance(B, K, st, BR.toAction(B, v, q, m));
    }
    if (JSON.stringify(st.result.rows.map(r => r.total)) !== JSON.stringify(x.total)) throw new Error('game ' + i + ' ends differently');
  }
  net.stop(); ms.sort((a, b) => a - b);
  console.log(`SAME ${c.same} of ${c.asked} choices (${(100 * c.same / c.asked).toFixed(2)}%) in ${c.games} games; a move ${ms[ms.length >> 1].toFixed(0)} ms${net.memory ? '; program memory ' + (net.memory() / 1e6).toFixed(1) + ' MB' : ''}`);
  console.log('SAME others [game, move, original, ours, how much ours prefers its own] ' + JSON.stringify(other));
}
function sum(label, z, files) {
  const P = files.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))), h = P[0], rows = P.flatMap(p => p.rows);
  for (const p of P) for (const k of ['rival', 'n', 'deals', 'seed', 'parts', 'tag']) if (p[k] !== h[k]) throw new Error('parts of different matches: ' + k);
  if (rows.length !== h.deals || new Set(rows.map(r => r.deal)).size !== h.deals || rows.some(r => r.share.length !== h.n)) throw new Error(`deals: ${rows.length} rows for ${h.deals}`);
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, x = rows.map(r => avg(r.share)), m = avg(x), se = Math.sqrt(x.reduce((s, y) => s + (y - m) ** 2, 0) / (x.length - 1) / x.length);
  const pc = y => (100 * y).toFixed(1) + '%', range = k => pc(Math.max(0, m - k * se)) + ' to ' + pc(Math.min(1, m + k * se));
  const ms = k => { const t = P.reduce((s, p) => [s[0] + p.time[k][0], s[1] + p.time[k][1]], [0, 0]); return t[1] ? (t[0] / t[1]).toFixed(0) + ' ms' : '-'; };
  console.log(`RESULT ${label}: ${h.n} players, DeepTTR small against ${h.n - 1} x ${h.tag}, seed ${h.seed}, ${h.deals} deals, ${h.deals * h.n} games`);
  console.log(`  wins ${pc(m)} (fair ${pc(1 / h.n)}), 95% ${range(1.96)}, wide (z ${z}) ${range(z)}`);
  console.log(`  points ${avg(rows.flatMap(r => r.pts)).toFixed(1)} against ${avg(rows.flatMap(r => r.other)).toFixed(1)}; shared wins ${rows.reduce((s, r) => s + r.tied, 0)}; a move: DeepTTR ${ms('net')}, rival ${ms('rival')}`);
}

const [cmd, ...a] = process.argv.slice(2);
(async () => {
  if (cmd === 'mirror') await mirror(a[0], a[1], +a[2]);
  else if (cmd === 'leak') leak(a[0], +a[1]);
  else if (cmd === 'play') await play(a[0], a[1], +a[2], +a[3], +a[4], +a[5], +a[6], a[7]);
  else if (cmd === 'sum') sum(a[0], +a[1], a.slice(2));
  else if (cmd === 'sheet') await sheet(+a[0], a[1]);
  else if (cmd === 'same') await same(a[0]);
  else throw new Error('mirror | leak | play | sum | sheet | same');
})().catch(e => { console.error(e); process.exit(1); });
