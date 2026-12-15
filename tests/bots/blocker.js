// Blocker (idea after willdzeng/ticket_to_ride's "Adversarial" player, BSD-3; rewritten): when a cheap open route
// sits on a rival's likely ticket path and taking it forces a long detour, claim it; otherwise play frozen Hard.
'use strict';
const { prep, hard, claim, isFirstAction, likelyTickets, X } = require('./common.js');
const MIN_DETOUR = 3, MAX_LEN = 3;

function choose(v, seat, level, rand) {
  const h = hard(v, seat, rand);
  if (!h || !isFirstAction(v, seat) || v.lastRound != null) return h;
  const c = prep(v, seat), m = c.m;
  let best = -1, bestDetour = MIN_DETOUR - 1e-9;
  for (let rival = 0; rival < v.players.length; rival++) {
    if (rival === seat || !(v.players[rival].routes || []).length) continue;
    for (const g of likelyTickets(c, rival, 3)) {
      // rival's cost for this ticket now, and without each open route on its path
      const cost = new Float64Array(m.R);
      for (let i = 0; i < m.R; i++) { const o = c.owner[i]; cost[i] = o === rival ? 0 : o < 0 ? m.len[i] : Infinity; }
      const d = X.dijkstra(m, cost, c.dk.ta[g.t], c.dk.tb[g.t]);
      if (d < 0) continue;
      for (const r of g.path) {
        if (c.owner[r] >= 0 || m.len[r] > MAX_LEN || !X.claimable(c, r)) continue;
        const save = cost[r]; cost[r] = Infinity; for (const s of m.sibs[r]) if (c.owner[s] < 0) cost[s] = Infinity;
        const d2 = X.dijkstra(m, cost, c.dk.ta[g.t], c.dk.tb[g.t]);
        cost[r] = save; for (const s of m.sibs[r]) if (c.owner[s] < 0) cost[s] = m.len[s];
        const detour = d2 < 0 ? 20 : d2 - d;
        if (detour > bestDetour) { bestDetour = detour; best = r; }
      }
    }
  }
  if (best >= 0) return claim(c, best, 'block a rival') || h;
  return h;
}
module.exports = { bot: 'blocker', choose };
