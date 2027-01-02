// Runs Expert's net (js/deepttr/, see NOTICE) away from the page. js/deepttr.js sends {id, load, map} once, then
// {id, view, seat}: what that seat may see, nothing else; the answer is {id, a, ms}: its move.
// The addresses are put together here so that sw.js does not find them: the net is about 5 MB and must not be fetched
// for people who never pick this level. FILES = made from both checksums (tests/deepttr.test.js says how), so new files get a new address.
'use strict';
const FILES = '18dc77cd';
const q = new URLSearchParams(self.location.search), v = k => '?v=' + (q.get(k) || '');
self.importScripts('graph.js' + v('graph'), 'engine.js' + v('engine'), 'deepttr.js' + v('deepttr'));
const at = name => new URL('./deepttr/' + name + '?v=' + FILES, self.location.href).href;
const program = at('net' + '.wasm'), weights = at('net' + '.bin');
let net = null;
async function get(url, more) { // more(): another piece came in, so a slow line isn't taken for a dead one
  const r = await fetch(url);
  if (!r.ok) throw new Error('deepttr: file ' + r.status);
  if (!r.body || !r.body.getReader) return r.arrayBuffer();
  const reader = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); more(); }
  return new Blob(parts).arrayBuffer();
}
self.onmessage = async e => {
  const d = e.data || {};
  try {
    if (d.load) {
      self.TTR.register(d.map);
      const more = () => self.postMessage({ id: d.id, more: true });
      if (!net) { const [a, b] = await Promise.all([get(program, more), get(weights, more)]); net = await self.DeepTTR.open(a, b); }
      self.postMessage({ id: d.id, files: [self.location.href, program, weights], memory: net.memory() });
      return;
    }
    const t = performance.now(), a = self.DeepTTR.decide(net, d.view, d.seat);
    self.postMessage({ id: d.id, a, ms: performance.now() - t });
  } catch (err) { self.postMessage({ id: d.id, error: String((err && err.message) || err) }); }
};
