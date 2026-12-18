// Browser check of the engagement/psychology features (run with the game on :8080):  node tools/features.cjs [outDir]
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }).catch(() => pw.chromium.launch({ channel: 'chrome' }));
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; const out = process.argv[2] || require('os').tmpdir();
  pg.on('pageerror', (e) => errs.push(e.message.slice(0, 300))); pg.on('console', (m) => { if (m.type() === 'error' && !/AudioContext|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  let pass = 0, fail = 0; const check = (n, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info}`); };
  await pg.goto('http://localhost:8080'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wox.onboarded.v2', '1'); }); await pg.reload(); await pg.waitForTimeout(2500);
  await pg.click('#m-play'); await pg.waitForTimeout(400); await pg.keyboard.press('Space'); await pg.waitForTimeout(2500);
  const G = (f) => pg.evaluate(f);
  // --- echo
  await G(() => { const g = window.__game; g.level.boy.body.setPosition({ x: 7.4, y: 7.0 }); g.level.boy.body.setLinearVelocity({ x: 0, y: 0 }); }); await pg.waitForTimeout(900);
  check('echo collected on touch', await G(() => window.__game.level.echoes[0].taken)); check('echo caption shown', await pg.evaluate(() => document.querySelector('#echo.show') !== null)); await pg.screenshot({ path: out + '/ft_echo.png' });
  check('journey bar visible', await pg.evaluate(() => getComputedStyle(document.querySelector('#journey')).opacity > 0.3));
  // --- journal
  await pg.keyboard.press('Tab'); await pg.waitForTimeout(500); check('journal opens with Tab', await pg.evaluate(() => !!document.querySelector('.journal.show'))); check('journal lists found echo', (await pg.textContent('.jl')).includes('ECHOES 1/8')); await pg.screenshot({ path: out + '/ft_journal.png' }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
  // --- death whisper + progress framing + assist
  const die = async (x) => { await G((x) => { const g = window.__game; g.level.boy.body.setPosition({ x, y: 7.3 }); g.level.wallX = x - 0.1; }, x); };
  await G(() => { const g = window.__game; g.level.boy.body.setPosition({ x: 20, y: 25 }); }); 
  await pg.waitForFunction(() => (document.querySelector('#fade .fw')?.textContent ?? '').length > 5, null, { timeout: 15000 }).catch(() => {});
  const w1 = await pg.evaluate(() => document.querySelector('#fade .fw')?.textContent ?? ''); check('death whisper shown (first death)', w1.length > 5, JSON.stringify(w1)); await pg.screenshot({ path: out + '/ft_whisper.png' }); await pg.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await G(() => { const g = window.__game; g.level.boy.body.setPosition({ x: 30 + 0, y: 25 }); }); await pg.waitForTimeout(3300); }
  check('adaptive assist rises after repeated deaths in one segment', await G(() => window.__game.assist >= 1), 'assist=' + await G(() => window.__game.assist)); check('assist slows the static (level.assist applied)', await G(() => window.__game.level.assist >= 1));
  // --- slow-mo near death
  await pg.waitForFunction(() => !window.__game.level.boy.dead && !window.__game.respawning && !window.__game.level.needsRespawn, null, { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(500);
  await G(() => { const L = window.__game.level; L.boy.hp = 30; L.boy.invuln = 0; L.boy.damage(10, L.boy.pos.x + 1, false, 'stalker'); }); await pg.waitForTimeout(150); check('clutch slow-motion triggers at low health', await G(() => window.__game.slowT > 0));
  // --- skin switching
  await G(async () => { const s = await import('/src/game/settings.ts'); s.settings.skin = 'chalk'; s.saveSettings(); }); 
  await pg.waitForFunction(() => window.__game.view.skin.loadedId === 'chalk', null, { timeout: 20000 }).catch(() => {});
  check('skin loads from /skins (parts mode)', await G(() => window.__game.view.skin.loadedId === 'chalk' && window.__game.view.skin.mode === 'parts'));
  await pg.keyboard.press('F3'); await pg.waitForFunction(() => window.__game.view.skin.loadedId !== 'chalk' && window.__game.view.skin.loadedId !== 'procedural' && window.__game.view.skin.loadedId !== 'hero-sheet', null, { timeout: 20000 }).catch(() => {}); check('F3 cycles to the next style', await G(() => !['chalk', 'procedural', 'hero-sheet'].includes(window.__game.view.skin.loadedId)), await G(() => window.__game.view.skin.loadedId));
  await G(async () => { const s = await import('/src/game/settings.ts'); s.settings.skin = 'procedural'; s.saveSettings(); }); await pg.waitForTimeout(800);
  check('filters active (post FX on)', await G(() => window.__game.view.mid.filters != null));
  console.log(`\n${pass} passed, ${fail} failed`, 'ERRS', JSON.stringify(errs.slice(0, 4))); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
