// Web Worker for the Expert computer (js/expert.js): thinks off the page's thread. The page passes the script
// versions in its URL (expert-worker.js?graph=1&engine=1&ai=1&expert=1&nets=usa) so the worker loads the same files.
// Message in: { id, view (the seat view), seat, knobs, capMs, seed, map }; out: { id, a, ms } or { id, error }.
'use strict';
(function () {
  const q = new URLSearchParams(self.location.search), v = k => (q.get(k) ? '?v=' + q.get(k) : '');
  self.importScripts('graph.js' + v('graph'), 'engine.js' + v('engine'), 'ai.js' + v('ai'), 'expert.js' + v('expert'), 'expert-eval.js' + v('expert'));
  // value nets per map (phase 2): nets=usa,germany; a map without its net searches the phase-1 way
  for (const id of (q.get('nets') || 'usa').split(',').filter(Boolean)) { try { self.importScripts('expert-net-' + id + '.js' + v('expert')); } catch (e) { /* no net: plain search */ } }
  function mulberry(a) { a = a >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  self.onmessage = ev => {
    const d = ev.data || {};
    try {
      // the map travels once (first message for that map), then stays registered here
      if (d.map) self.TTR.register(d.map);
      if (!d.view) { self.postMessage({ id: d.id, ok: true }); return; }
      const t0 = performance.now();
      const X = self.TTRExpert, k = Object.assign({}, X.parseKnobs(d.knobs || ''), { maxMs: d.capMs || 4000 });
      const a = X.withKnobs(k).choose(d.view, d.seat, 'expert', mulberry(d.seed || 1));
      self.postMessage({ id: d.id, a, ms: performance.now() - t0 });
    } catch (e) { self.postMessage({ id: d.id, error: String((e && e.message) || e) }); }
  };
})();
