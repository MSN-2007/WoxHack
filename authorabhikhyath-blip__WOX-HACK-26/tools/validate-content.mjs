// Validates team-authored content before it is merged:  npm run validate
//  - src/content/npcs.json   (personas, lore, chips, allowed actions)
//  - src/content/story.json  (prologue, endings, whispers, echoes)
//  - public/skins/*/skin.json (character art manifests + file existence)
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'); let errors = 0, warns = 0;
const err = (m) => { errors++; console.log('  ERROR ', m); }; const warn = (m) => { warns++; console.log('  warn  ', m); }; const ok = (m) => console.log('  ok    ', m);
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { err(`${f}: cannot parse JSON (${e.message})`); return null; } };
const ACTIONS = ['NONE', 'OPEN_GATE', 'DROP_BRIDGE', 'FLIP_SWITCH_LEFT', 'FLIP_SWITCH_RIGHT', 'JOIN_BOSS_FIGHT'];

console.log('NPCs (src/content/npcs.json)');
const npcs = read('src/content/npcs.json');
if (npcs) {
  if (!npcs.world || npcs.world.length < 40) err('"world" lore is missing or too short'); else ok('world lore present');
  for (const n of npcs.npcs ?? []) {
    const need = ['id', 'name', 'role', 'color', 'blip', 'trust0', 'voice', 'persona', 'opening', 'lore', 'secret', 'allowedActions', 'chips', 'unknown'];
    const miss = need.filter((k) => n[k] === undefined); if (miss.length) { err(`${n.id ?? '?'}: missing ${miss.join(', ')}`); continue; }
    if (!/^#[0-9a-fA-F]{6}$/.test(n.color)) err(`${n.id}: color must be #rrggbb`);
    if (n.trust0 < 0 || n.trust0 > 100) err(`${n.id}: trust0 must be 0..100`);
    if (n.lore.length < 3) warn(`${n.id}: only ${n.lore.length} lore facts (aim for 5+; the AI may only state facts from here)`);
    if (n.chips.length < 3 || n.chips.length > 5) warn(`${n.id}: ${n.chips.length} chips (3-5 recommended)`);
    for (const a of n.allowedActions) if (!ACTIONS.includes(a)) err(`${n.id}: unknown action ${a}`);
    if (n.opening.split(/[.!?]/).length > 6) warn(`${n.id}: opening line is long (keep it punchy)`);
    try { new RegExp(n.voice.pick, 'i'); } catch { err(`${n.id}: voice.pick is not a valid regex`); }
    ok(`${n.id}: ${n.lore.length} lore facts, ${n.chips.length} chips, actions [${n.allowedActions.join(', ')}]`);
  }
}

console.log('Story (src/content/story.json)');
const story = read('src/content/story.json');
if (story) {
  if (!Array.isArray(story.prologue) || !story.prologue.length) err('prologue must be a non-empty array'); else { story.prologue.forEach((p, i) => { if (!p.line || !p.ms) err(`prologue[${i}] needs line and ms`); }); ok(`prologue: ${story.prologue.length} beats, ${(story.prologue.reduce((a, p) => a + p.ms, 0) / 1000).toFixed(0)}s`); }
  for (const e of ['A', 'B', 'C']) if (!story.endings?.[e]?.title || !story.endings?.[e]?.text) err(`ending ${e} needs title and text`); else ok(`ending ${e}: ${story.endings[e].title}`);
  for (const k of ['first', 'retry', 'further', 'wall', 'fall', 'bell', 'stalker', 'rubble', 'erasure']) if (!story.whispers?.[k]?.length) err(`whispers.${k} is empty`);
  const lvl = fs.readFileSync(path.join(root, 'src/game/levels/severance.ts'), 'utf8'); const lvlIds = [...lvl.matchAll(/id: '(e\d+)'/g)].map((m) => m[1]);
  const ids = new Set((story.echoes ?? []).map((e) => e.id)); for (const i of lvlIds) if (!ids.has(i)) err(`level places echo ${i} but story.json has no text for it`);
  for (const e of story.echoes ?? []) { if (!lvlIds.includes(e.id)) warn(`story echo ${e.id} is not placed in the level`); if (!e.text || e.text.length > 220) warn(`echo ${e.id}: keep the text under ~220 characters`); }
  ok(`echoes: ${(story.echoes ?? []).length} texts, ${lvlIds.length} placed`);
}

console.log('Character skins (public/skins)');
const sd = path.join(root, 'public/skins'); const PARTS = ['head', 'torso', 'upperArm', 'foreArm', 'thigh', 'shin', 'foot', 'blade'];
function png(f) { try { const b = fs.readFileSync(f); if (b.slice(1, 4).toString() !== 'PNG') return null; return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; } catch { return null; } }
if (fs.existsSync(sd)) for (const d of fs.readdirSync(sd, { withFileTypes: true })) {
  if (!d.isDirectory()) continue; const f = path.join(sd, d.name, 'skin.json'); if (!fs.existsSync(f)) { err(`${d.name}: no skin.json`); continue; }
  let m; try { m = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err(`${d.name}: skin.json invalid (${e.message})`); continue; }
  if (!['parts', 'frames', 'procedural'].includes(m.mode)) { err(`${d.name}: mode must be parts | frames | procedural`); continue; }
  const files = []; if (m.mode === 'parts') { for (const p of ['head', 'torso', 'thigh', 'shin', 'upperArm', 'foreArm']) if (!m.parts?.[p]) err(`${d.name}: parts.${p} is required`); Object.entries(m.parts ?? {}).forEach(([k, v]) => { if (!PARTS.includes(k)) warn(`${d.name}: unknown part ${k}`); files.push(v.img); if (!(v.w > 0)) err(`${d.name}: parts.${k}.w (metres) required`); }); }
  if (m.mode === 'frames') { if (!m.frames?.states?.idle?.length) err(`${d.name}: frames.states.idle is required`); Object.values(m.frames?.states ?? {}).forEach((a) => files.push(...a)); if (!(m.frames?.height > 0)) err(`${d.name}: frames.height (metres) required`); }
  Object.values(m.npcs ?? {}).forEach((n) => files.push(n.img));
  let bad = 0; for (const fn of new Set(files)) { const p = png(path.join(sd, d.name, fn)); if (!p) { err(`${d.name}: ${fn} missing or not a PNG`); bad++; } else if (p.w > 2048 || p.h > 2048) warn(`${d.name}: ${fn} is ${p.w}x${p.h} (keep under 2048 for speed)`); }
  if (!bad) ok(`${d.name} (${m.mode}): ${new Set(files).size} images OK`);
}
console.log(`\n${errors} error(s), ${warns} warning(s)`); process.exit(errors ? 1 : 0);
