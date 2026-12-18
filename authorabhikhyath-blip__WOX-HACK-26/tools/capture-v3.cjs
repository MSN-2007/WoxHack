// Screens for the combat/stamina/onboarding/hourglass build.  node tools/capture-v3.cjs [outDir]  (game on :8080)
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
(async () => {
  const out = process.argv[2] || 'docs/screenshots/v3'; const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; pg.on('pageerror', (e) => errs.push(e.message.slice(0, 300))); pg.on('console', (m) => { if (m.type() === 'error' && !/AudioContext|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const shot = (n) => pg.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80 }); const G = (f, a) => pg.evaluate(f, a);
  await pg.goto('http://localhost:8080'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(2500);
  await pg.click('#m-play'); await pg.waitForTimeout(600); await pg.keyboard.press('Space').catch(() => {}); await pg.waitForSelector('.ob.show', { timeout: 30000 }).catch(() => {});
  // the cinematic may need skipping
  for (let i = 0; i < 20 && !(await pg.$('.ob .panel')); i++) { await pg.keyboard.press('Space'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800); }
  await pg.waitForTimeout(500); await shot('ob1_welcome'); await pg.click('[data-next]'); await pg.waitForTimeout(300);
  for (const k of ['KeyD', 'Space', 'KeyJ', 'KeyL', 'ControlLeft']) { await pg.keyboard.down(k); await pg.waitForTimeout(90); await pg.keyboard.up(k); } await pg.waitForTimeout(250); await shot('ob2_controls_try');
  await pg.click('[data-next]'); await pg.waitForTimeout(500); await shot('ob3_bars'); await pg.click('[data-next]'); await pg.waitForTimeout(300); await shot('ob4_comfort'); await pg.click('[data-next]'); await pg.waitForTimeout(2800);
  console.log('onboarding done, game mode', await G(() => window.__game.mode, null), 'onboardedKey', await G(() => localStorage.getItem('wox.onboarded.v2')));
  // switch to the artist sprite sheet skin
  await G(async () => { const s = await import('/src/game/settings.ts'); s.settings.skin = 'hero-sheet'; s.saveSettings(); }); await pg.waitForFunction(() => window.__game.view.skin.loadedId === 'hero-sheet', null, { timeout: 20000 }).catch(() => {});
  // give the blade, put an enemy near
  await G(() => { const g = window.__game, L = g.level; L.boy.hasBlade = true; L.boy.body.setPosition({ x: 51, y: 7.3 }); L.wallX = 0; g.cam.x = 52; const s = L.stalkers[0]; s.body.setPosition({ x: 54.2, y: 7.3 }); }); await pg.waitForTimeout(700); await shot('c1_stalker_bar_idle');
  await pg.keyboard.press('KeyJ'); await pg.waitForTimeout(110); await shot('c2_light_attack'); await pg.waitForTimeout(700);
  await pg.keyboard.press('KeyL'); await pg.waitForTimeout(420); await shot('c3_heavy_attack'); await pg.waitForTimeout(800); await shot('c4_damage_numbers');
  await G(() => { const L = window.__game.level; L.boy.stamina = 20; }); await pg.keyboard.down('ControlLeft'); await pg.keyboard.down('KeyD'); await pg.waitForTimeout(500); await shot('c5_sprint_stamina'); await pg.keyboard.up('KeyD'); await pg.keyboard.up('ControlLeft');
  await G(() => { const L = window.__game.level; L.boy.stamina = 100; L.boy.exhausted = false; L.boy.body.setPosition({ x: 70, y: 4 }); L.stalkers.forEach((s) => s.body.setPosition({ x: 71.4, y: 7.3 })); }); await pg.waitForTimeout(150); await pg.keyboard.down('KeyS'); await pg.keyboard.press('KeyJ'); await pg.waitForTimeout(500); await shot('c6_plunge_slam'); await pg.keyboard.up('KeyS');
  await pg.keyboard.press('F4'); await pg.waitForTimeout(300); await G(() => { const L = window.__game.level; L.boy.body.setPosition({ x: 100, y: 7.3 }); }); await pg.waitForTimeout(300); await pg.keyboard.press('KeyJ'); await pg.waitForTimeout(150); await shot('c7_hitboxes'); await pg.keyboard.press('F4');
  // hourglass
  await G(() => { const g = window.__game, L = g.level; L.wallX = 150; L.boy.body.setPosition({ x: 214, y: 7.3 }); g.cam.x = 220; }); await pg.waitForTimeout(1500); await shot('h1_hourglass_a'); await G(() => { const g = window.__game; g.level.boy.body.setPosition({ x: 222, y: 5.5 }); }); await pg.waitForTimeout(1800); await shot('h2_hourglass_b');
  console.log('ERRS', JSON.stringify(errs)); await b.close();
})();
