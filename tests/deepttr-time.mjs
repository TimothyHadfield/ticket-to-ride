/* Expert's net on the USA map: time and memory in Safari's engine and in Chrome (Linux only: it reads /proc).
     node tests/deepttr-time.mjs [chromium|webkit]
   Chrome's own slow-down does not reach workers, so GitHub runs this twice: as it is, and with the whole browser held to
   a quarter of one processor (deepttr-check.yml). "loop" is a fixed piece of work in a worker: it shows how slow it was.
   Memory is what all of the browser's processes hold together (shared parts counted once), looked at 20 times a second;
   the same page with the old Expert (js/expert-worker.js) is measured beside it. */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright'), ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.json': 'application/json' };
const server = createServer(async (q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(d); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const games = JSON.parse(readFileSync(join(ROOT, 'tests/deepttr-games.json'), 'utf8')).slice(0, 4);
function held() { // MB held by this script's child processes
  const kids = {}; for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = s.slice(s.lastIndexOf(')') + 2).split(' ')[1]; (kids[pp] = kids[pp] || []).push(d); } catch (e) { /* gone */ }
  let kb = 0; const walk = p => { for (const k of kids[p] || []) { try { const m = /^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${k}/smaps_rollup`, 'utf8')); if (m) kb += +m[1]; } catch (e) { /* gone */ } walk(k); } };
  walk(String(process.pid)); return kb / 1024;
}
async function peak(fn) { let top = held(), on = true; const t = (async () => { while (on) { top = Math.max(top, held()); await new Promise(r => setTimeout(r, 50)); } })(); const out = await fn(); on = false; await t; return [out, Math.round(Math.max(top, held()))]; }
for (const engine of process.argv[2] ? [process.argv[2]] : ['webkit', 'chromium']) {
  for (const who of ['net', 'old']) {
    const b = await pw[engine].launch({ timeout: 120000 }), c = await b.newContext({ viewport: { width: 393, height: 659 }, serviceWorkers: 'block' }), p = await c.newPage();
    p.setDefaultTimeout(400000); await p.goto(`http://localhost:${server.address().port}/`, { timeout: 120000 }); await p.waitForFunction(() => window.DeepTTR && window.TTRApp && TTR.maps.usa || (document.querySelector('[data-st-card=usa]') || { click() {} }).click()); await p.waitForTimeout(3000);
    const before = Math.round(held());
    const loop = await p.evaluate(() => new Promise(ok => { const w = new Worker(URL.createObjectURL(new Blob(['const t=performance.now();let x=1;for(let i=0;i<3e8;i++)x=(Math.imul(x,31)+i)|0;postMessage([performance.now()-t,x])']))); w.onmessage = e => { ok(Math.round(e.data[0])); w.terminate(); }; }));
    const [t, top] = await peak(() => p.evaluate(async ([games, who]) => {
      const D = DeepTTR, x = D._x, B = x.board(), t0 = performance.now(), ms = []; let program = 0, load = 0, ask;
      if (who === 'net') { const n = D.create(() => new Worker('js/deepttr-worker.js?graph=15&engine=24&deepttr=1')); program = (await n.load()).memory; load = Math.round(performance.now() - t0); ask = (s, q) => n.choose(s, q); }
      else { const n = TTRExpertClient.make({ T: TTR, AI: TTRAI, Expert: TTRExpert, timeoutMs: 60000, capMs: 4000, worker: () => new Worker('js/expert-worker.js?graph=15&engine=24&ai=24&expert=6&nets=usa,usa-3p,usa-4p,germany') }); ask = (s, q) => n.move(s, q); }
      for (const g of who === 'net' ? games : games.slice(0, 1)) {
        let s = D.start(TTR.newGame(TTR.maps.usa, { seed: g.seed, seats: Array.from({ length: g.n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'expert' })) }));
        for (const [k, m] of g.moves.entries()) {
          const q = s.phase === 'setup' ? [...Array(g.n).keys()].map(j => (s.firstPlayer + j) % g.n).find(j => s.players[j].pending) : s.turn;
          if (k % (who === 'net' ? 4 : 12) === 0) { const t = performance.now(); await ask(s, q); ms.push(performance.now() - t); }
          s = D.step(s, x.toAction(B, TTR.view(s, q), q, m));
        }
      }
      const first = Math.round(ms[0]); ms.sort((a, b) => a - b);
      return { load, moves: ms.length, first, middle: Math.round(ms[ms.length >> 1]), longest: Math.round(ms[ms.length - 1]), programMB: +(program / 1e6).toFixed(1) };
    }, [games, who]));
    const good = who === 'old' || t.longest < 2000;
    console.log(`${good ? 'ok   ' : 'FAIL '}${engine} ${who === 'net' ? 'net: longest move under 2 s' : 'old Expert, to compare'}  ${JSON.stringify(Object.assign({ loop }, t, { browserMB: before, peakMB: top, added: top - before }))}`);
    if (!good) process.exitCode = 1;
    await b.close();
  }
}
server.closeAllConnections(); server.close();
