// HoardCards (after Õunmaa 2022, Leiden MSc): draw train cards for about 20 turns (or until a rival runs low on
// trains), then claim the longest routes on its ticket plan. Tickets, second cards and tunnels as frozen Hard.
'use strict';
const { T, prep, hard, claim, hardDraw, isFirstAction, X } = require('./common.js');
const HOARD_TURNS = 20, SAFE_TRAINS = 12;

function choose(v, seat, level, rand) {
  const h = hard(v, seat, rand);
  if (!h || !isFirstAction(v, seat)) return h;
  const me = v.players[seat], n = v.players.length;
  const myTurns = Math.floor(Math.max(0, (v.turnNo || 1) - 1) / n);
  const minTrains = Math.min(...v.players.map(p => p.trains));
  const legal = X.legalIn(v, seat);
  const c = prep(v, seat);
  const hoarding = v.lastRound == null && myTurns < HOARD_TURNS && minTrains > SAFE_TRAINS && legal.includes('draw') && T.handSize(me.hand) < 45;
  if (hoarding) {
    if (h.type === 'draw' || h.type === 'drawTickets') return h;
    return hardDraw(c, rand) || h;
  }
  // spending: the longest ready route on the plan first
  let best = -1;
  for (const r of c.plan.routes) if (X.claimable(c, r) && (best < 0 || c.m.len[r] > c.m.len[best])) best = r;
  if (best >= 0) return claim(c, best, 'longest route on the plan') || h;
  return h;
}
module.exports = { bot: 'hoard', choose };
