// Shared parts for the exploiter bots (docs/expert-computer-plan.md, "Bench and gates"). Every bot is frozen Hard
// (tests/baseline-ai.js) with one habit changed, rewritten from published descriptions (ideas only, no outside code).
// A bot sees only its seat view, like every computer.
'use strict';
const T = require('../../js/engine.js');
const H = require('../baseline-ai.js');
const X = H._x;

// Hard's context for this seat with its plan and card needs filled in (what Hard's own choose builds)
function prep(v, seat) {
  const c = X.ctx(v, seat, 'hard');
  const cn = id => c.ix.cityById[id].name;
  c.tname = t => cn(c.tickets[t].a) + '–' + cn(c.tickets[t].b);
  c.rname = r => cn(c.m.map.routes[r].a) + '–' + cn(c.m.map.routes[r].b);
  c.plan = X.plan(c, c.openT); c.need = X.cardNeed(c, c.plan.routes);
  return c;
}
function hard(v, seat, rand) { return H.choose(v, seat, 'hard', rand); }
function claim(c, r, why) { const pay = X.bestPay(c, r); return pay ? { type: 'claim', seat: c.seat, route: c.m.idOf[r], pay, why } : null; }
function hardDraw(c, rand) { return X.drawCard(c, 'hard', rand || (() => 0.5), false); }
const isFirstAction = (v, seat) => v.drew === 0 && !v.pendingTunnel && !v.players[seat].pending && v.phase === 'main';

// rivals' likely tickets: for each unseen ticket, the share of its cheapest path a rival has built (the page's guess)
function likelyTickets(c, rival, top) {
  const m = c.m, v = c.v, dk = c.dk;
  const mine = new Set(c.me.tickets);
  const base = new Float64Array(m.R), built = new Float64Array(m.R);
  for (let i = 0; i < m.R; i++) {
    const o = c.owner[i];
    base[i] = o < 0 || o === rival ? m.len[i] : Infinity;
    built[i] = o === rival ? 0 : o < 0 ? m.len[i] : Infinity;
  }
  const out = [];
  dk.tickets.forEach((t, k) => {
    if (mine.has(k)) return;
    const d0 = X.dijkstra(m, base, dk.ta[k], dk.tb[k]); if (d0 <= 0) return;
    const d1 = X.dijkstra(m, built, dk.ta[k], dk.tb[k]); if (d1 < 0) return;
    const share = (d0 - d1) / d0;
    if (share > 0) out.push({ t: k, share, path: m.path.slice() });
  });
  return out.sort((a, b) => b.share - a.share).slice(0, top);
}

module.exports = { T, H, X, prep, hard, claim, hardDraw, isFirstAction, likelyTickets };
