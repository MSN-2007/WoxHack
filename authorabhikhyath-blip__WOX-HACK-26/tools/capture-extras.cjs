// Screenshots for the engagement/psychology + free-shader + character-style features. Appends to docs/screenshots (numbering 31+).
// Usage: npm run dev (terminal 1), then: node tools/capture-extras.cjs
const fs = require('fs'); const path = require('path'); let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const SHOTS = path.resolve(__dirname, '..', 'docs', 'screenshots'); fs.mkdirSync(SHOTS, { recursive: true });
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }).catch(() => pw.chromium.launch({ channel: 'chrome' }));
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; pg.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
  let n = 30; const shot = async (name, clip) => { n++; const f = `${n}_${name}.jpg`; await pg.screenshot({ path: path.join(SHOTS, f), type: 'jpeg', quality: 88, ...(clip ? { clip } : {}) }); console.log('shot', f); };
  const G = (f, a) => pg.evaluate(f, a); const wait = (ms) => pg.waitForTimeout(ms);
  const tp = (x, y = 7.3) => G(([x, y]) => { const g = window.__game; g.level.boy.body.setPosition({ x, y }); g.level.boy.body.setLinearVelocity({ x: 0, y: 0 }); g.level.wallX = x - 44; g.cam.x = x; }, [x, y]);
  await pg.goto('http://localhost:8080'); await G(() => { localStorage.clear(); localStorage.setItem('wox.onboarded.v2', '1'); }); await pg.reload(); await wait(2500);
  await pg.click('#m-play'); await wait(400); await pg.keyboard.press('Space'); await wait(3000);
  await tp(6.2, 7.0); await wait(2500); await shot('echo_found_memory_fragment');
  await tp(47); await wait(1500); await pg.keyboard.press('Tab'); await wait(900); await shot('echoes_and_memories_journal'); await pg.keyboard.press('Escape'); await wait(500);
  await G(() => { const g = window.__game; g.level.boy.hasBlade = true; }); await tp(60); await wait(1800); await shot('journey_bar_and_echo_count_in_play');
  await tp(30); await G(() => { window.__game.level.wallX = 21; }); await wait(1800); await shot('free_shaders_godrays_and_glitching_unmaking');
  await G(() => { const g = window.__game; g.level.boy.body.setPosition({ x: 20, y: 25 }); });
  await pg.waitForFunction(() => (document.querySelector('#fade .fw')?.textContent ?? '').length > 5, null, { timeout: 25000 }).catch(() => {}); await wait(250); await shot('death_whisper_supportive_not_punishing');
  await pg.waitForFunction(() => !window.__game.respawning && !window.__game.level.boy.dead, null, { timeout: 30000 }).catch(() => {}); await wait(800);
  // character styles (hide HUD hints so the art is the subject)
  await pg.addStyleTag({ content: '#hint,#static,#journey,#hud,#toast,#zone,#echo{display:none!important}' });
  await G(() => { const g = window.__game; g.level.boy.hasBlade = true; g.level.wallX = 30; }); await tp(80); await G(() => { const g = window.__game; g.cam.zoom = 1.9; g.lastZoom = 1.9; }); await wait(800);
  for (const id of ['procedural', 'chalk', 'ghost', 'placeholder-frames']) { await G(async (id) => { const s = await import('/src/game/settings.ts'); s.settings.skin = id; s.saveSettings(); }, id); await pg.waitForFunction((id) => window.__game.view.skin.loadedId === id, id, { timeout: 25000 }).catch(() => {}); await wait(id === 'procedural' ? 3000 : 1800); await shot('character_style_' + id.replace('placeholder-', ''), { x: 280, y: 250, width: 720, height: 330 }); }
  await G(async () => { const s = await import('/src/game/settings.ts'); s.settings.skin = 'procedural'; s.saveSettings(); }); await wait(1500);
  // seal shockwave filter (frame-stepped so the ripple is caught)
  await pg.addStyleTag({ content: '#hint,#static,#journey{display:none!important}' });
  await G(() => { const g = window.__game; g.lastZoom = 0.8; g.bossHandled = true; const L = g.level; L.boss.intro = true; L.boss.active = true; L.boss.shield = 0; L.boss.seal = 3; L.boy.hasBlade = true; g.app.ticker.stop(); });
  await tp(256.4); await G(() => { const g = window.__game; for (let i = 0; i < 10; i++) g.frame(1000 / 60); g.app.render(); });
  await pg.keyboard.down('KeyJ'); await G(() => { const g = window.__game; for (let i = 0; i < 4; i++) g.frame(1000 / 60); }); await pg.keyboard.up('KeyJ');
  await G(() => { const g = window.__game; for (let i = 0; i < 30; i++) g.frame(1000 / 60); g.app.render(); }); await wait(300); await shot('seal_hit_shockwave_shader');
  console.log('ERRS', JSON.stringify(errs.slice(0, 4))); await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
