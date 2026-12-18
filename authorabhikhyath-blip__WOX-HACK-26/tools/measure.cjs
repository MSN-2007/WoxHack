// Honest footprint numbers for the pitch: first-load transfer (gzip for text, as a real host serves it), requests, JS heap, sim cost.  node tools/measure.cjs  (needs `npx vite preview --port 8090`)
const pw = require('playwright'); const zlib = require('zlib');
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } }); const res = [];
  pg.on('response', async (r) => { try { const buf = await r.body(); const ct = r.headers()['content-type'] || ''; const text = /javascript|css|html|json|svg/.test(ct); res.push({ url: r.url().replace(/^https?:\/\/[^/]+/, ''), raw: buf.length, wire: text ? zlib.gzipSync(buf, { level: 9 }).length : buf.length }); } catch {} });
  await pg.addInitScript(() => { localStorage.setItem('wox.onboarded.v2', '1'); }); await pg.goto('http://localhost:8090'); await pg.waitForTimeout(7000);
  const sum = (f) => res.filter(f).reduce((a, r) => a + r.wire, 0); const total = sum(() => true);
  console.log('REQUESTS', res.length, 'TOTAL_WIRE_KB', (total / 1024).toFixed(0), 'JS_KB', (sum((r) => /\.js/.test(r.url)) / 1024).toFixed(0), 'FONT_KB', (sum((r) => /woff/.test(r.url)) / 1024).toFixed(0), 'IMG_KB', (sum((r) => /\.png|\.jpg/.test(r.url)) / 1024).toFixed(0));
  await pg.click('#m-play'); await pg.waitForTimeout(8000); const heap = await pg.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1); console.log('JS_HEAP_MB', heap);
  const t0 = Date.now(); await b.close();
})();
