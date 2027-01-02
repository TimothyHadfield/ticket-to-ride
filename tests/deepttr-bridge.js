// Bridge between our engine and DeepTTR's network (docs/deepttr-plan.md). Our own code, written from the public
// description of its input; no outside code or weights live in this repo.
//   board(theirRoutes, theirTickets, ourMap)  lines up cities, routes, tickets and move numbers
//   tracker(n, first) + record(...)           what everybody at the table has seen happen so far
//   encode(B, K, view, seat)                  the network's input from ONE seat's view and that public record
//   toAction(B, view, seat, move)             its move number -> our engine's action
// Hidden cards can't get in by construction: the tracker is fed only what T.view(state, -1) shows (everybody hidden)
// and encode takes only T.view(state, seat). tests/deepttr-arena.js leak checks that and plants three peeks.
'use strict';
const T = require('../js/engine.js');
const G = require('../js/graph.js');

const COL = ['black', 'blue', 'green', 'orange', 'pink', 'red', 'white', 'yellow', 'loco'];
const CI = Object.fromEntries(COL.map((c, i) => [c, i]));
const LOCO = 8, EVENTS = 32;
const EV = { TAKE: 1, BLIND: 2, CLAIM: 3, DRAW: 4, KEEP: 5, OPEN: 6, WIPE: 7, SHUFFLE: 8, PASS: 9 };
const SIZES = { routes: 3600, cities: 288, tickets: 150, players: 200, global: 58, slots: 5, offer: 3, events: 160, legal: 422 };
const FLOATS = ['routes', 'cities', 'tickets', 'players', 'global'], INTS = ['slots', 'offer', 'events'];
const POINTS = [0, 1, 2, 4, 7, 10, 15];

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bste?\b\.?/g, 'st').replace(/[^a-z]/g, '');
const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

function board(rf, tf, map) {
  const nameOf = Object.fromEntries(map.cities.map(c => [c.id, plain(c.name)]));
  const cities = rf.cities.map(plain), cityIdx = Object.fromEntries(cities.map((c, i) => [c, i]));
  const must = (ok, msg) => { if (!ok) throw new Error('boards differ: ' + msg); };
  must(cities.length === 36 && map.cities.length === 36, 'number of cities');
  for (const c of map.cities) must(cityIdx[nameOf[c.id]] != null, 'city ' + c.name);
  const free = map.routes.map(r => ({ r, key: pairKey(nameOf[r.a], nameOf[r.b]) + '|' + (r.color === 'gray' ? 'grey' : r.color) + '|' + r.len }));
  const routes = rf.routes.map((x, i) => {
    const key = pairKey(plain(x.a), plain(x.b)) + '|' + x.color + '|' + x.length;
    const k = free.findIndex(f => f.key === key);
    must(k >= 0, 'route ' + i + ' ' + key);
    const r = free.splice(k, 1)[0].r;
    return { id: r.id, a: cityIdx[plain(x.a)], b: cityIdx[plain(x.b)], color: x.color === 'grey' ? null : CI[x.color], len: x.length };
  });
  must(!free.length && routes.length === 100, 'number of routes');
  const byId = Object.fromEntries(routes.map((r, i) => [r.id, i]));
  const ours = Object.fromEntries(map.routes.map(r => [r.id, r]));
  for (const r of routes) { const t = ours[r.id]; r.twins = (t.sibs || (t.twin ? [t.twin] : [])).map(id => byId[id]); }
  routes.forEach((r, i) => must(r.twins.length === routes.filter((q, j) => j !== i && pairKey(q.a, q.b) === pairKey(r.a, r.b)).length, 'double of route ' + i));
  const deck = map.ticketDecks[0].tickets, left = deck.map((t, i) => i);
  const tickets = tf.tickets.map((x, i) => {
    const k = left.findIndex(j => pairKey(nameOf[deck[j].a], nameOf[deck[j].b]) === pairKey(plain(x.a), plain(x.b)) && deck[j].pts === x.points);
    must(k >= 0, 'ticket ' + i + ' ' + x.a + ' ' + x.b + ' ' + x.points);
    return { ours: left.splice(k, 1)[0], a: cityIdx[plain(x.a)], b: cityIdx[plain(x.b)], pts: x.points };
  });
  must(!left.length && tickets.length === 30, 'number of tickets');
  const ticketOf = []; tickets.forEach((t, i) => { ticketOf[t.ours] = i; });
  const claims = [];
  routes.forEach((r, i) => { if (r.color == null) for (let c = 0; c < 8; c++) claims.push([i, c]); else claims.push([i, r.color]); });
  must(claims.length === 408, 'number of claims');
  const claimAt = Object.fromEntries(claims.map(([r, c], i) => [r + '/' + c, i]));
  return { map, routes, byId, tickets, ticketOf, claims, claimAt, nClaim: 408 };
}

// ---------------------------------------------------------------- what the whole table has seen
function tracker(n, first) {
  const z = () => Array.from({ length: n }, () => 0), z9 = () => Array.from({ length: n }, () => Array(9).fill(0));
  return { n, first, turnOf: {}, paidOf: {}, blind: z(), taken: z9(), paid: z9(), ticketDraws: z(), ticketsKept: z(), openKept: z(), shuffles: 0, events: [] };
}
function note(K, kind, actor, card, route, count) { K.events.push([kind, actor, card, route, count]); if (K.events.length > EVENTS) K.events.shift(); }
const wipesIn = log => log.filter(l => /^Three locomotives face up/.test(l.text)).length;
const openSlots = v => v.faceUp.filter(c => !c).length;

// The row replaced at the deal, before anyone has moved.
function started(K, v) { for (let i = wipesIn(v.log); i > 0; i--) note(K, EV.WIPE, K.first, 9, -1, 0); }

// act: a public description of the move; v0, v1: T.view(state, -1) before and after it, v1.log holding this move only.
function publicAct(a, v1) {
  if (a.type === 'keepTickets') return { type: 'keep', seat: a.seat, k: a.keep.length };
  if (a.type === 'draw') return { type: 'draw', seat: a.seat, from: a.from };
  if (a.type === 'drawTickets') return { type: 'tickets', seat: a.seat, k: v1.players[a.seat].pending.count };
  if (a.type === 'claim') return { type: 'claim', seat: a.seat, route: a.route, pay: { color: a.pay.color, n: a.pay.n, locos: a.pay.locos }, paidAs: a.paidAs };
  if (a.type === 'pass') return { type: 'pass', seat: a.seat };
  throw new Error('no such move on this map: ' + a.type);
}
function record(B, K, act, v0, v1) {
  const q = act.seat;
  // the two piles as everybody can count them: a reshuffle is seen when the deck is empty and a card is needed
  let d = v0.trainDeck, x = v0.discard.length;
  const pull = () => { if (!d) { if (!x) return false; d = x; x = 0; K.shuffles++; note(K, EV.SHUFFLE, q, 9, -1, 0); } d--; return true; };
  const refill = holes => {
    for (let i = 0; i < holes; i++) if (!pull()) break;
    for (let w = wipesIn(v1.log); w > 0; w--) { note(K, EV.WIPE, q, 9, -1, 0); x += 5; for (let i = 0; i < 5; i++) pull(); }
  };
  if (act.type === 'keep') {
    if (v0.phase === 'setup') {
      K.openKept[q] = act.k;
      if (v1.phase !== 'setup') for (let i = 0; i < K.n; i++) { const s = (K.first + i) % K.n; note(K, EV.OPEN, s, 9, -1, K.openKept[s]); }
    } else { K.ticketsKept[q] += act.k; note(K, EV.KEEP, q, 9, -1, act.k); }
  } else if (act.type === 'tickets') { K.ticketDraws[q]++; note(K, EV.DRAW, q, 9, -1, act.k); }
  else if (act.type === 'draw' && act.from === 'deck') { pull(); K.blind[q]++; note(K, EV.BLIND, q, 9, -1, 0); if (openSlots(v0)) refill(openSlots(v0)); }
  else if (act.type === 'draw') { const c = CI[v0.faceUp[act.from]]; K.taken[q][c]++; note(K, EV.TAKE, q, c, -1, 0); refill(openSlots(v0) + 1); }
  else if (act.type === 'claim') {
    const r = B.byId[act.route], p = act.pay, c = act.paidAs != null ? act.paidAs : p.color != null ? CI[p.color] : B.routes[r].color != null ? B.routes[r].color : 0;
    K.turnOf[r] = v0.turnNo; K.paidOf[r] = [c, p.locos];
    K.paid[q][c] += p.n; K.paid[q][LOCO] += p.locos;
    note(K, EV.CLAIM, q, c, r, p.locos);
    x += p.n + p.locos;
    if (openSlots(v0)) refill(openSlots(v0));
  } else if (act.type === 'pass') note(K, EV.PASS, q, 9, -1, 0);
}

// ---------------------------------------------------------------- one seat's view -> the network's input
function phaseOf(v, seat) { return v.players[seat].pending ? 2 : v.drew ? 1 : 0; }
function legalMoves(B, v, seat) {
  const out = [], p = v.players[seat];
  if (p.pending) { const n = p.pending.tickets.length; for (let m = 1; m < (1 << n); m++) if (bits(m) >= Math.min(p.pending.min, n)) out.push(B.nClaim + 7 + m - 1); return out; }
  const pile = v.trainDeck > 0 || v.discard.length > 0;
  if (v.drew) { v.faceUp.forEach((c, i) => { if (c && c !== 'loco') out.push(B.nClaim + i); }); if (pile) out.push(B.nClaim + 5); return out; }
  const open = B.routes.map((r, i) => v.owner[r.id] == null && p.trains >= r.len && !barred(B, v, seat, i));
  B.claims.forEach(([r, c], i) => { if (open[r] && p.hand[COL[c]] + p.hand.loco >= B.routes[r].len) out.push(i); });
  v.faceUp.forEach((c, i) => { if (c) out.push(B.nClaim + i); });
  if (pile) out.push(B.nClaim + 5);
  if (v.ticketDeck > 0) out.push(B.nClaim + 6);
  return out;
}
const bits = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
const bothOpen = (B, v) => v.players.length >= B.map.bothDoublesFrom;
const closed = (B, v, r) => !bothOpen(B, v) && B.routes[r].twins.some(j => v.owner[B.routes[j].id] != null);
const barred = (B, v, seat, r) => closed(B, v, r) || B.routes[r].twins.some(j => v.owner[B.routes[j].id] === seat);

function toAction(B, v, seat, m) {
  const p = v.players[seat];
  if (m < 0) return { type: 'pass', seat };
  if (m < B.nClaim) {
    const [r, c] = B.claims[m], len = B.routes[r].len, n = Math.min(p.hand[COL[c]], len);
    // paidAs: its move always names a colour, also when only locomotives are paid; ours then has none
    return { type: 'claim', seat, route: B.routes[r].id, pay: { color: n ? COL[c] : null, n, locos: len - n }, paidAs: c };
  }
  const k = m - B.nClaim;
  if (k < 5) return { type: 'draw', seat, from: k };
  if (k === 5) return { type: 'draw', seat, from: 'deck' };
  if (k === 6) return { type: 'drawTickets', seat };
  return { type: 'keepTickets', seat, keep: p.pending.tickets.filter((t, i) => (k - 6) >> i & 1) };
}
// our action -> its move number, or -2 when it has none (paying locomotives while holding the colour)
function toMove(B, v, seat, a) {
  const p = v.players[seat];
  if (a.type === 'draw') return B.nClaim + (a.from === 'deck' ? 5 : a.from);
  if (a.type === 'drawTickets') return B.nClaim + 6;
  if (a.type === 'pass') return -1;
  if (a.type === 'keepTickets') return B.nClaim + 6 + p.pending.tickets.reduce((m, t, i) => m | (a.keep.includes(t) ? 1 << i : 0), 0);
  const r = B.byId[a.route], R = B.routes[r];
  for (const c of a.pay.color != null ? [CI[a.pay.color]] : R.color != null ? [R.color] : [0, 1, 2, 3, 4, 5, 6, 7]) {
    if (Math.min(p.hand[COL[c]], R.len) === a.pay.n) return B.claimAt[r + '/' + c];
  }
  return -2;
}

function fresh() {
  const o = {};
  for (const k of FLOATS) o[k] = new Float32Array(SIZES[k]);
  for (const k of INTS) o[k] = new Int32Array(SIZES[k]);
  o.legal = new Uint8Array(SIZES.legal);
  return o;
}
// peek (tests only): the full state, from which a planted cheat reads 'hand' | 'tickets' | 'deck'
function encode(B, K, v, seat, peek) {
  const o = fresh(), n = v.players.length, me = v.players[seat], rel = q => (q + n - seat) % n;
  const opening = v.phase === 'setup', offer = me.pending ? me.pending.tickets.map(t => B.ticketOf[t]) : [];
  const own = new Set(me.tickets.map(t => B.ticketOf[t])), locos = me.hand.loco;
  // routes
  B.routes.forEach((r, i) => {
    const f = o.routes, at = i * 36, w = v.owner[r.id];
    if (w == null) {
      f[at] = 1;
      if (closed(B, v, i)) f[at + 6] = 1;
      else if (barred(B, v, seat, i)) f[at + 7] = 1;
      else {
        const best = (r.color != null ? me.hand[COL[r.color]] : Math.max(...COL.slice(0, 8).map(c => me.hand[c]))) + locos;
        const short = Math.max(0, r.len - best);
        if (!short && me.trains >= r.len) f[at + 8] = 1;
        f[at + 9] = short / 6;
      }
    } else f[at + 1 + rel(w)] = 1;
    f[at + 10 + r.len - 1] = 1;
    f[at + 16 + (r.color == null ? 8 : r.color)] = 1;
    f[at + 25] = POINTS[r.len] / 15;
    if (w != null) {
      const [c, k] = K.paidOf[i];
      f[at + 26] = K.turnOf[i] / 100; f[at + 27 + c] = 1; f[at + 35] = k / 6;
      o.cities[r.a * 8 + rel(w)] += 0.25; o.cities[r.b * 8 + rel(w)] += 0.25;
    }
  });
  // tickets
  B.tickets.forEach((t, i) => {
    const at = i * 5, C = (k, x) => { o.cities[t.a * 8 + k] += x; o.cities[t.b * 8 + k] += x; };
    if (own.has(i)) {
      o.tickets[at] = 1;
      const d = B.map.ticketDecks[0].tickets[t.ours];
      if (G.connected(B.map, me.routes, d.a, d.b)) { o.tickets[at + 3] = 1; C(7, 1); }
      C(5, 1);
    } else if (offer.includes(i)) { o.tickets[at + 1] = 1; C(6, 1); } else o.tickets[at + 2] = 1;
    o.tickets[at + 4] = t.pts / 22;
    if (peek && peek.tickets && peek.tickets.players.some((p, q) => q !== seat && p.tickets.includes(t.ours))) o.tickets[at + 2] = 0;
  });
  // seats
  const trail = v.players.map(p => G.longestTrail(B.map, p.routes).len), bestTrail = Math.max(...trail);
  v.players.forEach((p, q) => {
    const f = o.players, at = rel(q) * 40, mine = q === seat;
    f[at] = 1;
    f[at + 1] = mine ? 1 : 0; // asked only when this seat is to move
    f[at + 2] = p.trains / 45;
    f[at + 3] = p.routes.reduce((s, id) => s + POINTS[B.routes[B.byId[id]].len], 0) / 100;
    f[at + 4] = (mine ? T.handSize(p.hand) : p.handCount) / 20;
    f[at + 5] = (mine ? p.tickets.length : opening ? 0 : p.ticketCount) / 8;
    const known = peek && peek.hand ? peek.hand.players[q].hand : p.seen || {};
    COL.forEach((c, j) => { f[at + 6 + j] = (known[c] || 0) / 5; });
    f[at + 15] = K.blind[q] / 20;
    f[at + 16] = K.taken[q].reduce((a, b) => a + b, 0) / 20;
    f[at + 17] = K.ticketDraws[q] / 4;
    f[at + 18] = K.ticketsKept[q] / 6;
    if (!opening) f[at + 19] = K.openKept[q] / 3;
    f[at + 20] = trail[q] / 30;
    f[at + 21] = bestTrail > 0 && trail[q] === bestTrail ? 1 : 0;
    for (let c = 0; c < 9; c++) { f[at + 22 + c] = K.taken[q][c] / 10; f[at + 31 + c] = K.paid[q][c] / 20; }
  });
  // the table
  const g = o.global;
  g[phaseOf(v, seat)] = 1; g[4] = 1; g[5] = opening ? 1 : 0;
  if (v.turnsLeft != null) { g[6] = 1; g[7] = v.turnsLeft / n; }
  g[8] = v.trainDeck / 110;
  if (peek && peek.deck) { const k = peek.deck.trainDeck; g[8] += k.length ? (1 + CI[k[k.length - 1]]) / 1000 : 0; }
  const thrown = Array(9).fill(0); for (const c of v.discard) thrown[CI[c]]++;
  COL.forEach((c, j) => { g[9 + j] = thrown[j] / 14; g[18 + j] = me.hand[c] / 12; });
  const up = Array(9).fill(0); for (const c of v.faceUp) if (c) up[CI[c]] = Math.fround(up[CI[c]] + Math.fround(0.2));
  up.forEach((x, j) => { g[27 + j] = x; });
  g[36] = offer.length / 3;
  g[37] = me.pending ? me.pending.min / 2 : 0;
  g[38] = (opening ? 0 : v.turnNo - 1) / 100;
  g[39 + n - 2] = 1;
  g[43] = (opening ? 30 - 3 * n : v.ticketDeck) / 30; // in the opening: as dealt, returned tickets not yet told
  g[44] = K.shuffles / 5;
  g[45] = opening ? 1 : 0;
  g[46] = 1; g[47] = 1; g[49] = 1; // the official rules
  for (let i = 0; i < 5; i++) o.slots[i] = v.faceUp[i] ? CI[v.faceUp[i]] : 9;
  for (let i = 0; i < 3; i++) o.offer[i] = i < offer.length ? offer[i] : 30;
  const pad = EVENTS - K.events.length;
  for (let i = 0; i < EVENTS; i++) {
    const e = i < pad ? [0, 5, 9, 100, 0] : K.events[i - pad];
    o.events.set(i < pad ? e : [e[0], rel(e[1]), e[2], e[3] < 0 ? 100 : e[3], e[4]], i * 5);
  }
  for (const m of legalMoves(B, v, seat)) o.legal[m] = 1;
  return o;
}
function differs(a, b) { // the first difference between two inputs, or null
  for (const k of FLOATS.concat(INTS, 'legal')) for (let i = 0; i < SIZES[k]; i++) if (a[k][i] !== Math.fround(b[k][i])) return k + '[' + i + '] ' + a[k][i] + ' against ' + b[k][i];
  return null;
}
// one input as bytes: 4296 floats, 168 whole numbers, 422 marks (+2 to fill up)
const FRAME = 4 * (3600 + 288 + 150 + 200 + 58) + 4 * 168 + 424;
function pack(o) {
  const b = Buffer.alloc(FRAME); let at = 0;
  for (const k of FLOATS.concat(INTS, 'legal')) { const a = o[k]; Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(b, at); at += a.byteLength; }
  return b;
}
function firstChoice(logits, legal) { let m = -1; for (const a of legal) if (m < 0 || logits[a] >= logits[m]) m = a; return m; }

module.exports = { COL, CI, FRAME, board, tracker, started, publicAct, record, encode, legalMoves, toAction, toMove, differs, pack, firstChoice, wipesIn };
