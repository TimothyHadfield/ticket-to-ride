// The exported network in a real page, one thread as on GitHub Pages (docs/deepttr-plan.md). GitHub runners only.
//   node tests/deepttr-page.mjs <positions.bin> <model folder> <folder with playwright and onnxruntime-web> [how many]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const [pos, dir, mods, many] = process.argv.slice(2);
const need = createRequire(path.resolve(mods, 'x.js'));
const pw = need('playwright'), dist = path.join(path.resolve(mods), 'node_modules/onnxruntime-web/dist');
const data = fs.readFileSync(pos), expect = JSON.parse(fs.readFileSync(path.join(dir, 'expect.json'), 'utf8'));
const FRAME = 4 * (4296 + 168) + 424, N = Math.min(+many || 300, expect.length), step = Math.floor(expect.length / N);
const sample = Buffer.concat(Array.from({ length: N }, (_, i) => data.subarray(i * step * FRAME, (i * step + 1) * FRAME)));
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html' };
const used = new Map();
const server = http.createServer((q, r) => {
  const name = path.basename(q.url.split('?')[0]) || 'index.html';
  let b = name === 'index.html' ? Buffer.from('<!doctype html><script src="ort.wasm.min.js"></script>') : name === 'sample.bin' ? sample : null;
  if (!b) { const f = [path.join(dist, name), path.join(dir, name)].find(x => fs.existsSync(x)); if (!f) { r.writeHead(404); r.end(); return; } b = fs.readFileSync(f); if (f.startsWith(dist)) used.set(name, [b.length, zlib.gzipSync(b, { level: 9 }).length]); }
  r.writeHead(200, { 'content-type': types[path.extname(name)] || 'application/octet-stream' }); r.end(b);
}).listen(0);
await new Promise(ok => server.once('listening', ok));
const url = 'http://127.0.0.1:' + server.address().port + '/';

async function inPage([model, n, frame]) {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = '/';
  const t0 = performance.now(), s = await ort.InferenceSession.create('/' + model + '.onnx', { executionProviders: ['wasm'] }), load = performance.now() - t0;
  const buf = await (await fetch('/sample.bin')).arrayBuffer(), ms = [], picks = [];
  const shapes = { routes: [1, 100, 36], cities: [1, 36, 8], tickets: [1, 30, 5], players: [1, 5, 40], global: [1, 58], slots: [1, 5], offer: [1, 3], events: [1, 32, 5] };
  for (let i = 0; i < n; i++) {
    let at = i * frame; const feed = {};
    for (const [k, d] of Object.entries(shapes)) { const size = d.reduce((a, b) => a * b, 1), f = k !== 'slots' && k !== 'offer' && k !== 'events'; feed[k] = new ort.Tensor(f ? 'float32' : 'int32', f ? new Float32Array(buf, at, size) : new Int32Array(buf, at, size), d); at += 4 * size; }
    const legal = new Uint8Array(buf, at, 422), t = performance.now(), x = (await s.run(feed)).logits.data; ms.push(performance.now() - t);
    let m = -1; for (let a = 0; a < 422; a++) if (legal[a] && (m < 0 || x[a] >= x[m])) m = a;
    picks.push(m);
  }
  ms.sort((a, b) => a - b);
  return { load, mid: ms[n >> 1], slow: ms[Math.floor(n * 0.95)], picks };
}
for (const kind of ['webkit', 'chromium']) {
  const br = await pw[kind].launch();
  for (const model of ['full', 'int8']) {
    const page = await br.newPage(); await page.goto(url);
    const r = await page.evaluate(inPage, [model, N, FRAME]);
    const same = r.picks.filter((m, i) => m === expect[i * step]).length;
    console.log(`SITE ${kind} ${model}: same first choice as the original on ${same} of ${N}; ready in ${r.load.toFixed(0)} ms; a move ${r.mid.toFixed(0)} ms, 95% under ${r.slow.toFixed(0)} ms`);
    await page.close();
  }
  await br.close();
}
for (const [f, [a, b]] of used) console.log(`SITE also loaded: ${f} ${a} bytes, gzip ${b}`);
server.close();
