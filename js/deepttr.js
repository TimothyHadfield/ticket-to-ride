// Expert on the USA map: DeepTTR's small trained net (see NOTICE, docs/deepttr-plan.md). Used only where it was measured
// stronger than js/expert.js: the classic tickets, official rules, PLAYERS below. Everywhere else Expert stays js/expert.js.
//
//   start(state)          a fresh game -> the same game, with the public record the net needs (state.pub) if it fits
//   step(state, action)   T.apply that also keeps that record; a game without one goes straight through T.apply
//   fits(state)           does the net play the Expert seats of this game?
//   load(), choose(state, seat), ready()   the page's side of js/deepttr-worker.js (nothing is fetched before load)
//
// No hidden cards: the record is fed only from T.view(state, -1), where every hand and ticket is hidden, and only
// T.view(state, seat) travels to the worker. It never falls back to another player: a failure is an error the page shows.
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const T = isNode ? require('./engine.js') : root.TTR, G = isNode ? require('./graph.js') : root.TTRGraph;
  const TAG = 'deepttr@ab7ef0e/8bit';
  const PLAYERS = [2, 3, 4, 5];
  // No answer after this long = broken (a move takes well under a second); loading: no new piece of the files for this
  // long. Only time with the page on screen counts: a phone stops hidden pages.
  const MOVE_MS = 20000, LOAD_MS = 30000;
  const WORKER = 'js/deepttr-worker.js?graph=15&engine=24&deepttr=1';

  const COL = ['black', 'blue', 'green', 'orange', 'pink', 'red', 'white', 'yellow', 'loco'];
  const CI = Object.fromEntries(COL.map((c, i) => [c, i]));
  const LOCO = 8, EVENTS = 32, CLAIMS = 408, MOVES = 422;
  const EV = { TAKE: 1, BLIND: 2, CLAIM: 3, DRAW: 4, KEEP: 5, OPEN: 6, WIPE: 7, SHUFFLE: 8, PASS: 9 };
  const SIZES = { routes: 3600, cities: 288, tickets: 150, players: 200, global: 58, slots: 5, offer: 3, events: 160 };
  const FLOATS = ['routes', 'cities', 'tickets', 'players', 'global'], INTS = ['slots', 'offer', 'events'];
  const POINTS = [0, 1, 2, 4, 7, 10, 15];
  // our routes (r0..r99) and our classic tickets in the net's order; its cities are in alphabetical order.
  // tests/deepttr-bridge.js checks both against its own map files.
  const ROUTES = [1, 2, 0, 7, 8, 3, 6, 18, 17, 16, 37, 36, 40, 41, 62, 61, 66, 35, 4, 5, 13, 12, 9, 10, 11, 33, 34, 15, 14, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 59, 60, 58, 57, 56, 80, 81, 51, 52, 54, 55, 53, 77, 78, 79, 96, 50, 49, 48, 47, 72, 73, 74, 75, 76, 44, 46, 45, 39, 38, 42, 43, 63, 64, 65, 82, 83, 67, 68, 84, 85, 69, 70, 71, 86, 87, 91, 89, 90, 88, 92, 97, 93, 94, 98, 99, 95];
  const TICKETS = [20, 11, 10, 21, 18, 9, 24, 17, 6, 1, 25, 15, 16, 12, 0, 22, 27, 3, 4, 8, 14, 2, 28, 29, 23, 7, 5, 19, 26, 13];

  function boardOf(map) {
    const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const cities = map.cities.slice().sort((a, b) => (plain(a.name) < plain(b.name) ? -1 : 1)), cityIdx = Object.fromEntries(cities.map((c, i) => [c.id, i]));
    const ours = Object.fromEntries(map.routes.map(r => [r.id, r])), byId = Object.fromEntries(ROUTES.map((k, i) => ['r' + k, i]));
    const routes = ROUTES.map(k => { const r = ours['r' + k]; return { id: r.id, a: cityIdx[r.a], b: cityIdx[r.b], color: r.color === 'gray' ? null : CI[r.color], len: r.len, twins: (r.sibs || (r.twin ? [r.twin] : [])).map(id => byId[id]) }; });
    const deck = map.ticketDecks.find(d => d.id === 'classic').tickets;
    const tickets = TICKETS.map(k => ({ ours: k, a: cityIdx[deck[k].a], b: cityIdx[deck[k].b], pts: deck[k].pts }));
    const ticketOf = []; TICKETS.forEach((k, i) => { ticketOf[k] = i; });
    const claims = [];
    routes.forEach((r, i) => { if (r.color == null) for (let c = 0; c < 8; c++) claims.push([i, c]); else claims.push([i, r.color]); });
    const claimAt = Object.fromEntries(claims.map(([r, c], i) => [r + '/' + c, i]));
    return { map, deck, cities, routes, byId, tickets, ticketOf, claims, claimAt, nClaim: claims.length };
  }
  let B0 = null;
  function board() { const m = T.maps.usa; if (!m) throw new Error('deepttr: no USA map'); return B0 && B0.map === m ? B0 : (B0 = boardOf(m)); }

  // ---------------------------------------------------------------- what the whole table has seen
  function tracker(n, first) {
    const z = () => Array.from({ length: n }, () => 0), z9 = () => Array.from({ length: n }, () => Array(9).fill(0));
    return { n, first, turnOf: {}, paidOf: {}, blind: z(), taken: z9(), paid: z9(), ticketDraws: z(), ticketsKept: z(), openKept: z(), shuffles: 0, events: [] };
  }
  function note(K, kind, actor, card, route, count) { K.events.push([kind, actor, card, route, count]); if (K.events.length > EVENTS) K.events.shift(); }
  const wipesIn = log => log.filter(l => /^Three locomotives face up/.test(l.text)).length;
  const openSlots = v => v.faceUp.filter(c => !c).length;
  // the row replaced at the deal, before anyone has moved
  function started(K, v) { for (let i = wipesIn(v.log); i > 0; i--) note(K, EV.WIPE, K.first, 9, -1, 0); }

  // act: a public description of the move; v0, v1: T.view(state, -1) before and after it, v1.log holding this move only
  function publicAct(a, v1) {
    if (a.type === 'keepTickets') return { type: 'keep', seat: a.seat, k: new Set(a.keep).size };
    if (a.type === 'draw') return { type: 'draw', seat: a.seat, from: a.from };
    if (a.type === 'drawTickets') return { type: 'tickets', seat: a.seat, k: v1.players[a.seat].pending.count };
    if (a.type === 'claim') return { type: 'claim', seat: a.seat, route: a.route, pay: { color: a.pay.color, n: a.pay.n, locos: a.pay.locos }, paidAs: a.paidAs };
    if (a.type === 'pass') return { type: 'pass', seat: a.seat };
    throw new Error('deepttr: no such move on this map: ' + a.type);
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

  // ---------------------------------------------------------------- the game's side
  const suits = (mapId, deckId, n, options) => mapId === 'usa' && deckId === 'classic' && PLAYERS.includes(n) && !Object.values(options || {}).some(Boolean);
  const fits = st => !!st.pub && suits(st.mapId, st.deckId, st.players.length, st.options);
  function start(st) {
    if (!suits(st.mapId, st.deckId, st.players.length, st.options)) return st;
    st.pub = tracker(st.players.length, st.firstPlayer);
    started(st.pub, T.view(st, -1));
    return st;
  }
  function step(st, a) {
    if (!st.pub) return T.apply(st, a);
    const v0 = T.view(st, -1), s2 = T.apply(Object.assign({}, st, { log: [] }), a), v1 = T.view(s2, -1);
    record(board(), s2.pub, publicAct(a, v1), v0, v1);
    s2.log = st.log.concat(s2.log).slice(-400); // as the engine keeps it
    return s2;
  }

  // ---------------------------------------------------------------- one seat's view -> the net's input
  const bits = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
  const closed = (B, v, r) => v.players.length < B.map.bothDoublesFrom && B.routes[r].twins.some(j => v.owner[B.routes[j].id] != null);
  const barred = (B, v, seat, r) => closed(B, v, r) || B.routes[r].twins.some(j => v.owner[B.routes[j].id] === seat);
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
  // peek (tests only): the full state, from which a planted cheat reads 'hand' | 'tickets' | 'deck'
  function encode(B, K, v, seat, peek) {
    const o = {}, n = v.players.length, me = v.players[seat], rel = q => (q + n - seat) % n;
    for (const k of FLOATS) o[k] = new Float32Array(SIZES[k]);
    for (const k of INTS) o[k] = new Int32Array(SIZES[k]);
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
        const d = B.deck[t.ours];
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
    g[me.pending ? 2 : v.drew ? 1 : 0] = 1; g[4] = 1; g[5] = opening ? 1 : 0;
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
      const e = i < pad ? null : K.events[i - pad];
      o.events.set(e ? [e[0], rel(e[1]), e[2], e[3] < 0 ? 100 : e[3], e[4]] : [0, 5, 9, 100, 0], i * 5);
    }
    return o;
  }
  /** Of equal ones the last, as in the original. */
  function firstChoice(logits, legal) { let m = -1; for (const a of legal) if (m < 0 || logits[a] >= logits[m]) m = a; return m; }

  // ---------------------------------------------------------------- the program (js/deepttr/, built from tools/deepttr/)
  async function open(wasm, file) {
    const x = (await WebAssembly.instantiate(wasm, {})).instance.exports;
    const at = x.room(file.byteLength);
    new Uint8Array(x.memory.buffer, at, file.byteLength).set(new Uint8Array(file.buffer || file, file.byteOffset || 0, file.byteLength));
    if (!x.start()) throw new Error('deepttr: the net file does not fit the program');
    const input = x.input();
    return {
      memory: () => x.memory.buffer.byteLength,
      logits(o) {
        let p = input;
        for (const k of FLOATS) { new Float32Array(x.memory.buffer, p, SIZES[k]).set(o[k]); p += 4 * SIZES[k]; }
        for (const k of INTS) { new Int32Array(x.memory.buffer, p, SIZES[k]).set(o[k]); p += 4 * SIZES[k]; }
        return new Float32Array(x.memory.buffer, x.run(), MOVES).slice();
      },
    };
  }
  /** The net's move for the seat whose view this is. */
  function decide(net, v, seat) {
    const B = board(), legal = legalMoves(B, v, seat);
    return toAction(B, v, seat, legal.length < 2 ? (legal.length ? legal[0] : -1) : firstChoice(net.logits(encode(B, v.pub, v, seat)), legal));
  }

  // ---------------------------------------------------------------- the page's side of the worker
  /** makeWorker() makes the worker (tests hand in a pretend one). */
  function create(makeWorker, { hidden = () => typeof document !== 'undefined' && document.hidden, tick = 1000, moveMs = MOVE_MS, loadMs = LOAD_MS } = {}) {
    let w = null, loading = null, ready = false, seq = 0;
    const waiting = new Map();
    function fail(err) { // everything waiting fails; the next load() starts afresh
      const all = [...waiting.values()];
      if (w) w.terminate();
      w = null; loading = null; ready = false; waiting.clear();
      all.forEach(x => { clearInterval(x.timer); x.rej(err); });
    }
    function ask(msg, ms) {
      return new Promise((res, rej) => {
        const id = ++seq;
        const x = { res, rej, ms, left: ms };
        x.timer = setInterval(() => { if (!hidden() && (x.left -= tick) <= 0) fail(new Error('deepttr: no answer')); }, tick);
        waiting.set(id, x);
        w.postMessage(Object.assign({ id }, msg));
      });
    }
    function load() {
      if (loading) return loading;
      try {
        const map = board().map;
        w = makeWorker();
        w.onmessage = e => {
          const d = e.data || {}, x = waiting.get(d.id);
          if (d.error) return fail(new Error(d.error));
          if (x && d.more) { x.left = x.ms; return; } // a piece of the files came in
          if (x) { waiting.delete(d.id); clearInterval(x.timer); x.res(d); }
        };
        w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); fail(new Error('deepttr: ' + (e && e.message || 'worker'))); };
        loading = ask({ load: true, map }, loadMs).then(d => { ready = true; return d; });
      } catch (e) { w = null; return Promise.reject(e); }
      return loading;
    }
    function choose(st, seat) {
      if (!fits(st)) return Promise.reject(new Error('deepttr: not its kind of game'));
      const view = T.view(st, seat);
      return load().then(() => ask({ view, seat }, moveMs)).then(d => {
        try { T.apply(st, d.a); if (d.a.seat !== seat) throw new Error('seat'); } catch (e) { const err = new Error('deepttr: its move is not legal here'); fail(err); throw err; }
        return { a: d.a, ms: d.ms };
      });
    }
    return { load, choose, get ready() { return ready; } };
  }
  const page = typeof window !== 'undefined' && root.Worker ? create(() => new root.Worker(WORKER)) : null;
  /** Load it, and ask the offline worker (sw.js) to keep its files, so it also plays without internet. */
  function load() {
    if (!page) return Promise.reject(new Error('deepttr: no worker'));
    return page.load().then(d => {
      try { if (d.files && navigator.serviceWorker) navigator.serviceWorker.ready.then(r => { if (r.active) r.active.postMessage({ type: 'pwa:cache', urls: d.files }); }); } catch (e) { /* online play goes on */ }
      d.files = null;
    });
  }

  const api = {
    TAG, PLAYERS, suits, fits, start, step, load, choose: (st, seat) => page.choose(st, seat), ready: () => !!page && page.ready, create, open, decide,
    _x: { COL, CI, SIZES, FLOATS, INTS, ROUTES, TICKETS, boardOf, board, tracker, started, publicAct, record, wipesIn, legalMoves, toAction, encode, firstChoice },
  };
  if (isNode) module.exports = api; else root.DeepTTR = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
