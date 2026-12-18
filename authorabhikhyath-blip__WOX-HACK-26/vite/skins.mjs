// Serves/emits /skins/index.json by scanning public/skins/*/skin.json, so dropping a folder in is all it takes.
import fs from 'node:fs'; import path from 'node:path';
const dir = () => path.resolve(process.cwd(), 'public/skins');
function scan() {
  const out = []; if (!fs.existsSync(dir())) return out;
  for (const d of fs.readdirSync(dir(), { withFileTypes: true })) { if (!d.isDirectory()) continue; const f = path.join(dir(), d.name, 'skin.json'); if (!fs.existsSync(f)) continue; try { const m = JSON.parse(fs.readFileSync(f, 'utf8')); out.push({ id: d.name, name: m.name || d.name, mode: m.mode || 'parts' }); } catch { console.warn('[skins] invalid skin.json in', d.name); } }
  return out;
}
export function skinsPlugin() {
  const handler = (_req, res) => { res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(scan())); };
  return { name: 'skins-index', configureServer(s) { s.middlewares.use('/skins/index.json', handler); }, configurePreviewServer(s) { s.middlewares.use('/skins/index.json', handler); },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'skins/index.json', source: JSON.stringify(scan()) }); } };
}
