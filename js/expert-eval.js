// Expert's position evaluator (docs/expert-computer-plan.md, phase 2): numbers about a position, a hand evaluator
// built on them, and the value net's forward pass. Everything here reads a position from ONE seat's side: rivals'
// hands and tickets are never read (a sampled world and the seat's real view give the same numbers), except with
// full = true (the hand evaluator inside a sampled world, where every seat's cards are that world's own).
// Numbers come from the site's own code (ai.js plan / cardNeed / ctx, graph.js longestTrail, engine scoring), so
// training data, the arena and the page all compute exactly the same thing.
// Browser: window.TTRExpertEval. Node: require('./expert-eval.js').
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const T = isNode ? require('./engine.js') : root.TTR;
  const G = isNode ? require('./graph.js') : root.TTRGraph;
  const AI = isNode ? require('./ai.js') : root.TTRAI;
  const X = AI._x;
  const { COLORS, LOCO } = T;
  const HAND = COLORS.concat([LOCO]);

  // ------------------------------------------------------------------ per-seat numbers
  // global numbers (NG) + per seat raw numbers (NR) + per seat derived numbers (ND)
  const NG = 7, NR = 20, ND = 12;
  const handCount = p => (p.hand ? T.handSize(p.hand) : (p.handCount || 0));
  const ticketCount = p => (p.tickets ? p.tickets.length : (p.ticketCount || 0));

  // estimated turns left for everyone (Hard's own formula: trains spent per turn so far, with a prior)
  function turnsLeftAll(s, map) {
    if (s.lastRound != null) return 1;
    const n = s.players.length, taken = Math.max(0, (s.turnNo || 1) - 1) / n;
    let best = Infinity;
    for (const p of s.players) {
      const rate = (map.trains - p.trains + 6) / (taken + 5);
      best = Math.min(best, Math.max(0, p.trains - 2) / Math.max(0.6, rate));
    }
    return best + 1;
  }

  // Hard's plan for one seat's open tickets, and what it says about them (only for a seat whose tickets we may read)
  function planOf(s, seat, turns) {
    const c = X.ctx(s, seat, 'hard'), tk = c.tickets;
    let done = 0, open = 0, failed = 0, planned = 0, routePts = 0;
    for (const t of c.doneT) done += tk[t].pts;
    for (const t of c.openT) open += tk[t].pts;
    const p = X.plan(c, c.openT);
    for (const t of p.failed) failed += tk[t].pts;
    planned = open - failed;
    for (const r of p.routes) routePts += c.m.pts[r];
    const cn = X.cardNeed(c, p.routes);
    const need = cn.short / 1.8 + p.routes.length;
    const P = AI.HARD;
    const odds = p.routes.length === 0 ? 1 : p.trains > c.me.trains ? 0.02 : 1 / (1 + Math.exp(-(turns - need - P.margin * 0.5) / P.sigma));
    return { done, open, failed, planned, trains: p.trains, claims: p.routes.length, short: cn.short, odds, routePts, tickets: c.doneT.length + c.openT.length };
  }

  // features(s, viewer, full) -> { g: Float32Array(NG), f: [Float32Array(NR + ND) per seat, in seat order], est: [expected final points per seat] }
  // s: a view of `viewer`'s seat or a full state. full: read every seat's hand and tickets (only inside a sampled world).
  function features(s, viewer, full) {
    const map = T.mapOf(s), n = s.players.length, R = T.rules(s);
    const turns = turnsLeftAll(s, map);
    const pax = map.passengers ? T.paxPoints(s) : null;
    const trails = s.players.map(p => G.longestTrail(map, p.routes).len);
    const topTrail = Math.max(...trails);
    const nTop = trails.filter(x => x === topTrail).length;
    let minTrains = Infinity; for (const p of s.players) minTrains = Math.min(minTrains, p.trains);
    const g = new Float32Array(NG);
    g[0] = n / 5; g[1] = Math.min(turns, 40) / 20; g[2] = s.lastRound != null ? 1 : 0; g[3] = minTrains / map.trains;
    g[4] = (s.turnNo || 0) / 150; g[5] = (typeof s.trainDeck === 'number' ? s.trainDeck : s.trainDeck.length) / 110; g[6] = s.discard.length / 110;
    const f = [], est = [];
    for (let k = 0; k < n; k++) {
      const p = s.players[k], x = new Float32Array(NR + ND), mine = k === viewer, know = mine || full;
      const routePts = T.liveRoutePoints(s, k);
      x[0] = mine ? 1 : 0;
      x[1] = routePts / 50; x[2] = p.trains / map.trains; x[3] = handCount(p) / 20; x[4] = ticketCount(p) / 5;
      x[5] = p.routes.length / 25; x[6] = ((k - s.turn + n) % n) / n;
      x[7] = R.stations ? (p.stations || 0) / 3 : 0; x[8] = pax ? pax[k] / 40 : 0;
      let seen = 0; for (const c in (p.seen || {})) seen += p.seen[c] || 0; x[9] = seen / 10;
      let held = 0;
      if (know) { const tk = X.deckData(X.compile(map), s.deckId).tickets; for (const t of p.tickets) held += tk[t].pts; if (p.hand) HAND.forEach((c, j) => { x[11 + j] = (p.hand[c] || 0) / 10; }); }
      x[10] = held / 40;
      // derived
      const d = NR;
      x[d] = trails[k] / 30; x[d + 1] = trails[k] === topTrail && topTrail > 0 ? 1 / nTop : 0;
      let e = routePts + (pax ? pax[k] : 0) + (R.stations ? (p.stations || 0) * R.stationPoints : 0) + (R.longest && x[d + 1] ? R.longest * x[d + 1] : 0);
      if (know) {
        const P = planOf(s, k, turns);
        x[d + 2] = P.done / 40; x[d + 3] = P.open / 40; x[d + 4] = P.trains / map.trains; x[d + 5] = P.failed / 40;
        x[d + 6] = P.short / 20; x[d + 7] = P.odds;
        const tix = P.done + P.planned * (2 * P.odds - 1) - P.failed;
        x[d + 8] = tix / 40; x[d + 9] = P.claims / 10;
        // trains not needed by the plan get spent on points (about 1.6 a train) if the game lasts long enough
        const spare = Math.max(0, Math.min(p.trains, turns * 2.2) - P.trains);
        e += tix + P.odds * P.routePts + 1.6 * spare;
        x[d + 10] = e / 100;
      } else {
        // a rival I can't see into: its known points plus an average-looking future (tickets unknown)
        x[d + 10] = e / 100;
      }
      x[d + 11] = Math.min(p.trains, turns * 2.2) / map.trains;
      f.push(x); est.push(e);
    }
    return { g, f, est };
  }

  // ------------------------------------------------------------------ hand evaluator (inside a full sampled world)
  // my chance to win = softmax over seats of (expected final points) / temp. Weights fitted on data (phase 2 notes).
  function handValue(s, seat, temp) {
    const F = features(s, seat, true);
    const t = temp || 12;
    let mx = -Infinity; for (const e of F.est) mx = Math.max(mx, e);
    let z = 0; const w = F.est.map(e => { const v = Math.exp((e - mx) / t); z += v; return v; });
    return w[seat] / z;
  }

  const api = { NG, NR, ND, features, handValue, turnsLeftAll, planOf };
  if (isNode) module.exports = api; else root.TTRExpertEval = api;
})(typeof window !== 'undefined' ? window : globalThis);
