// Always-blind: frozen Hard that never takes a face-up card (draws from the deck whenever the deck has cards).
'use strict';
const { hard } = require('./common.js');

function choose(v, seat, level, rand) {
  const h = hard(v, seat, rand);
  if (h && h.type === 'draw' && h.from !== 'deck' && (v.trainDeck > 0 || v.discard.length > 0)) return { type: 'draw', seat, from: 'deck', why: 'always blind' };
  return h;
}
module.exports = { bot: 'blind', choose };
