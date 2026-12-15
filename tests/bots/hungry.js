// Hungry (idea after de Mesentier Silva et al.'s ticket-hungry agent; rewritten): keeps every ticket it is offered
// and draws more whenever its plan is done and it has 10+ trains; otherwise frozen Hard.
'use strict';
const { prep, hard, isFirstAction, X } = require('./common.js');

function choose(v, seat, level, rand) {
  const h = hard(v, seat, rand);
  if (!h) return h;
  if (h.type === 'keepTickets') return Object.assign({}, h, { keep: v.players[seat].pending.tickets.slice(), why: 'keeps everything' });
  if (!isFirstAction(v, seat) || v.lastRound != null) return h;
  const c = prep(v, seat);
  if (!c.plan.routes.length && c.me.trains >= 10 && X.legalIn(v, seat).includes('drawTickets'))
    return { type: 'drawTickets', seat, long: X.mixLong(c, 'hard', () => 0.5, false), why: 'hungry for tickets' };
  return h;
}
module.exports = { bot: 'hungry', choose };
