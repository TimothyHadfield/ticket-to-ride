// Head-to-head arena: the current Hard (js/ai.js) against the frozen baseline Hard (tests/baseline-ai.js).
//   node tests/arena.js [games=200] [maps=usa,europe,nordic] [players=2] [--old-vs-old]
// Real engine, seeded and repeatable. Seats rotate (each player count: the new computer sits in every seat
// equally often; with 3+ players one seat is new, the rest baseline). Prints the new seat's win rate and
// average score margin (new minus mean of the others) with 95% intervals.
'use strict';
const path = require('path');
const T = require('../js/engine.js');
const NEW = require('../js/ai.js');
const OLD = require('./baseline-ai.js');

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function play(map, brains, seed) {
  const rand = rng(seed * 7919 + 13);
  let s = T.newGame(map, { seed, seats: brains.map((_, i) => ({ name: 'p' + i, kind: 'cpu', level: 'hard' })) });
  let steps = 0;
  while (s.phase !== 'over') {
    if (++steps > 5000) throw new Error('game did not end (seed ' + seed + ')');
    const seat = s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn;
    const a = brains[seat].choose(T.view(s, seat), seat, 'hard', rand);
    s = T.apply(s, a);
    s.log.length = 0;
  }
  return s.result.rows;
}

function run(mapId, games, players, oldVsOld) {
  const map = T.register(require(path.join(__dirname, '..', 'maps', mapId + '.json')));
  let wins = 0, ws = [], ms = [];
  for (let g = 0; g < games; g++) {
    const me = g % players;
    const brains = Array.from({ length: players }, (_, i) => (i === me && !oldVsOld ? NEW : OLD));
    const rows = play(map, brains, 1000 + g);
    const top = Math.max(...rows.map(r => r.total));
    const winners = rows.filter(r => r.total === top);
    const w = winners.some(r => r.seat === me) ? 1 / winners.length : 0;
    const mine = rows.find(r => r.seat === me).total;
    const others = rows.filter(r => r.seat !== me).reduce((t, r) => t + r.total, 0) / (players - 1);
    wins += w; ws.push(w); ms.push(mine - others);
  }
  const mean = a => a.reduce((t, x) => t + x, 0) / a.length;
  const ci = a => { const m = mean(a); return 1.96 * Math.sqrt(a.reduce((t, x) => t + (x - m) ** 2, 0) / (a.length - 1) / a.length); };
  const fair = 1 / players;
  console.log(`${mapId} ${players}p ${games} games: new seat wins ${(100 * mean(ws)).toFixed(1)}% ±${(100 * ci(ws)).toFixed(1)} (fair ${(100 * fair).toFixed(0)}%), margin ${mean(ms).toFixed(1)} ±${ci(ms).toFixed(1)} pts`);
}

if (require.main === module) {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const games = +(args[0] || 200), maps = (args[1] || 'usa,europe,nordic').split(','), players = +(args[2] || 2);
  for (const m of maps) run(m, games, players, process.argv.includes('--old-vs-old'));
}
module.exports = { run };
