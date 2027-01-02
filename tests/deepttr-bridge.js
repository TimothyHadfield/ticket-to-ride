// Test tools around js/deepttr.js, the code the page uses (docs/deepttr-plan.md): its board against DeepTTR's own map
// files, our moves as its move numbers, comparing two inputs, and packing one for the original network.
'use strict';
const D = require(process.env.DEEPTTR_JS || '../js/deepttr.js');
const { COL, CI, SIZES, FLOATS, INTS, boardOf } = D._x;

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bste?\b\.?/g, 'st').replace(/[^a-z]/g, '');
const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

/** Our board in its order, checked line by line against its files. */
function board(rf, tf, map) {
  const B = boardOf(map), must = (ok, msg) => { if (!ok) throw new Error('boards differ: ' + msg); };
  must(rf.cities.length === 36 && B.cities.length === 36, 'number of cities');
  rf.cities.forEach((c, i) => must(plain(c) === plain(B.cities[i].name), 'city ' + i + ' ' + c));
  must(rf.routes.length === 100 && new Set(B.routes.map(r => r.id)).size === 100, 'number of routes');
  rf.routes.forEach((x, i) => {
    const r = B.routes[i], ends = [x.a, x.b].map(c => rf.cities.indexOf(c));
    must(pairKey(r.a, r.b) === pairKey(ends[0], ends[1]) && r.len === x.length && (r.color == null ? 'grey' : COL[r.color]) === x.color, 'route ' + i);
    must(r.twins.length === rf.routes.filter((q, j) => j !== i && pairKey(q.a, q.b) === pairKey(x.a, x.b)).length, 'double of route ' + i);
  });
  must(tf.tickets.length === 30 && new Set(B.tickets.map(t => t.ours)).size === 30 && map.ticketDecks[0].tickets.length === 30, 'number of tickets');
  tf.tickets.forEach((x, i) => { const t = B.tickets[i]; must(pairKey(t.a, t.b) === pairKey(rf.cities.indexOf(x.a), rf.cities.indexOf(x.b)) && t.pts === x.points, 'ticket ' + i); });
  must(B.claims.length === 408 && rf.players_for_both_doubles === map.bothDoublesFrom, 'claims or doubles');
  return B;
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
function differs(a, b) { // the first difference between two inputs, or null
  for (const k of FLOATS.concat(INTS)) for (let i = 0; i < SIZES[k]; i++) if (a[k][i] !== Math.fround(b[k][i])) return k + '[' + i + '] ' + a[k][i] + ' against ' + b[k][i];
  return null;
}
// one input as bytes: 4296 floats, 168 whole numbers, 422 marks for the legal moves (+2 to fill up)
const FRAME = 4 * (4296 + 168) + 424;
function pack(o, legal) {
  const b = Buffer.alloc(FRAME); let at = 0;
  for (const k of FLOATS.concat(INTS)) { const a = o[k]; Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(b, at); at += a.byteLength; }
  for (const m of legal) b[at + m] = 1;
  return b;
}
module.exports = Object.assign({}, D._x, { D, FRAME, board, toMove, differs, pack });
