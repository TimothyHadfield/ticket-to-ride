// The page's side of the Expert computer: asks js/expert-worker.js (a Web Worker) for a move so the screen never
// freezes, and falls back to Hard when the worker is missing, fails or takes too long. Only the seat's view
// (T.view) travels to the worker, so Expert can't see more than that seat could.
//   const XC = TTRExpertClient.make({ T, AI, Expert, worker: () => new Worker('js/expert-worker.js?...'), timeoutMs: 6000 });
//   XC.move(state, seat, knobs).then(({ a, by, ms }) => ...)   by = 'expert' | 'hard' (fallback)
(function (root) {
  'use strict';
  function make(o) {
    const { T, AI, Expert } = o, timeoutMs = o.timeoutMs || 6000, capMs = o.capMs || 4000;
    let w = null, broken = false, seq = 0;
    const waiting = new Map(), sent = new Set();
    function worker() {
      if (w || broken || !o.worker) return w;
      try {
        w = o.worker();
        w.onmessage = ev => { const d = ev.data || {}, f = waiting.get(d.id); if (f) { waiting.delete(d.id); f(d); } };
        w.onerror = () => { broken = true; for (const f of waiting.values()) f({ error: 'worker error' }); waiting.clear(); w = null; sent.clear(); };
      } catch (e) { broken = true; w = null; }
      return w;
    }
    const hard = (view, seat) => AI.choose(view, seat, 'hard');
    function move(st, seat, knobs) {
      const view = T.view(st, seat), t0 = Date.now();
      const ww = worker();
      if (!ww) { // no worker (old browser / Node): think here, with the time cap as a safety net
        try {
          const E = knobs ? Expert.withKnobs(Object.assign({}, Expert.parseKnobs(knobs), { maxMs: capMs })) : Expert.withKnobs({ maxMs: capMs });
          return Promise.resolve({ a: E.choose(view, seat, 'expert', Math.random), by: 'expert', ms: Date.now() - t0 });
        } catch (e) { return Promise.resolve({ a: hard(view, seat), by: 'hard', ms: Date.now() - t0, error: String(e && e.message || e) }); }
      }
      return new Promise(res => {
        const id = ++seq;
        const timer = setTimeout(() => { waiting.delete(id); res({ a: hard(view, seat), by: 'hard', ms: Date.now() - t0, error: 'timeout' }); }, timeoutMs);
        waiting.set(id, d => {
          clearTimeout(timer);
          if (d.error || !d.a) { res({ a: hard(view, seat), by: 'hard', ms: Date.now() - t0, error: d.error || 'no move' }); return; }
          res({ a: d.a, by: 'expert', ms: Date.now() - t0, think: d.ms });
        });
        const map = T.mapOf(st), first = !sent.has(map.id); // the worker gets each map once
        try { ww.postMessage({ id, view, seat, knobs: knobs || null, capMs, seed: Math.floor(Math.random() * 2147483647) + 1, map: first ? map : null }); sent.add(map.id); }
        catch (e) { waiting.delete(id); clearTimeout(timer); res({ a: hard(view, seat), by: 'hard', ms: Date.now() - t0, error: 'post failed' }); }
      });
    }
    return { move, hard, terminate() { if (w) w.terminate(); w = null; } };
  }
  const api = { make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TTRExpertClient = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
