// Long-Route Junkie (idea after de Mesentier Silva et al. 2017/2018; rewritten): whenever a route of 5+ cars can be
// claimed, claim the longest one; otherwise play frozen Hard.
'use strict';
const { prep, hard, claim, isFirstAction, X } = require('./common.js');

function choose(v, seat, level, rand) {
  const h = hard(v, seat, rand);
  if (!h || !isFirstAction(v, seat)) return h;
  const c = prep(v, seat);
  let best = -1;
  for (let r = 0; r < c.m.R; r++) if (c.m.len[r] >= 5 && X.claimable(c, r) && (best < 0 || c.m.len[r] > c.m.len[best])) best = r;
  if (best >= 0) return claim(c, best, 'longest route') || h;
  return h;
}
module.exports = { bot: 'longroute', choose };
