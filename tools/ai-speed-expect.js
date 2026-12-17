// Records tests/ai-speed-expect.json: the Expert's moves (USA 4p, net usa4p2, c6/f32) with the FROZEN Hard
// (tests/ai-ref.js loaded in place of js/ai.js), so tests/ai-speed.test.js can check the faster js/ai.js against it.
// Usage: node tools/ai-speed-expect.js [moves=8]
'use strict';
const path = require('path'), fs = require('fs');
const aiPath = require.resolve('../js/ai.js');
require.cache[aiPath] = { id: aiPath, filename: aiPath, loaded: true, exports: require('../tests/ai-ref.js') };
const T = require('../js/engine.js'), AI = require('../js/ai.js'), EX = require('../js/expert.js');
if (AI !== require('../tests/ai-ref.js')) throw new Error('reference Hard not in place');
const { loadMap } = require('./sim.js');
const seatToMove = s => (s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const want = +(process.argv[2] || 8);
const map = loadMap('usa'), E = EX.withKnobs('wusa4p2/c6/f32');
let s = T.newGame(map, { seed: 4404, seats: Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })) });
const got = [];
for (let k = 0; k < 200 && s.phase !== 'over' && got.length < want; k++) {
  const p = seatToMove(s);
  if (p === 0 && k % 9 === 0) { const a = E.choose(T.view(s, p), p, 'expert', rng(k)); got.push(JSON.stringify(a)); }
  s = T.apply(s, AI.choose(T.view(s, p), p, 'hard', rng(k + 7))); s.log.length = 0;
}
fs.writeFileSync(path.join(__dirname, '..', 'tests', 'ai-speed-expect.json'), JSON.stringify(got, null, 1) + '\n');
console.log(got.length, 'moves');
