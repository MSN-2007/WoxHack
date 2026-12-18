// Browser E2E against the running game (npm run dev): real UI, real cloud AI (offline fallback). Usage: node tools/e2e.cjs [outDir]
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); } const chromium = pw.chromium;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }).catch(() => chromium.launch({ channel: 'chrome' }));
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 400))); pg.on('console', m => { if (m.type() === 'error' && !/AudioContext/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  const out = process.argv[2] || require('os').tmpdir(); const log = (...a) => console.log(...a);
  await pg.goto('http://localhost:8080'); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForTimeout(2500);
  await pg.click('#m-play'); await pg.waitForTimeout(600); await pg.keyboard.press('Space'); await pg.waitForTimeout(900); for (let i = 0; i < 30 && !(await pg.$('.ob .panel')); i++) { await pg.keyboard.press('Space'); await pg.waitForTimeout(700); } await pg.click('[data-skip]'); await pg.waitForTimeout(1800);
  const tp = async (x) => { await pg.evaluate((x) => { const g = window.__game; const L = g.level; L.boy.body.setPosition({ x, y: 7.3 }); L.boy.body.setLinearVelocity({ x: 0, y: 0 }); L.wallX = x - 40; g.cam.x = x; }, x); await pg.waitForTimeout(500); };
  const say = async (t, wait = 25000) => { await pg.fill('#dlg input', t); await pg.keyboard.press('Enter'); await pg.waitForFunction(() => !document.querySelector('#dlg .think'), null, { timeout: wait }); await pg.waitForTimeout(3600); return pg.textContent('#dlg .text'); };
  const info = () => pg.evaluate(() => { const g = window.__game; const m = JSON.parse(localStorage.getItem('wox.minds.v2') || '{}'); return { gate: !!g.level.flags.gateOpen, bridge: g.level.bridge.state, marrow: g.level.marrow.holding, trust: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.trust])), mem: JSON.parse(localStorage.getItem('wox.shared.v2') || '[]').length }; });
  const last = () => pg.evaluate(async () => { const m = await import('/src/game/ai/mind.ts'); return ['vane', 'marrow', 'sera', 'discard'].map((id) => { const x = m.mindFor(id).last; return x ? `${id}:${x.provider}/${x.model.split('/').pop()} ${x.ms}ms emo=${x.emotion} Δ${x.trust_delta} act=${x.world_action}` : null; }).filter(Boolean).join(' | '); });

  // ---- Puzzle 1: Vane
  await tp(80); await pg.keyboard.press('KeyE'); await pg.waitForSelector('#dlg.show'); await pg.waitForTimeout(2500);
  log('VANE opening:', (await pg.textContent('#dlg .text')).slice(0, 90));
  log('1 >', await say('please open the gate'));
  log('2 >', await say('The Festival is every three years, at midnight. You lied about it being yearly.'));
  log('3 >', await say("You look afraid, Vane. I'm not stopping, because someone is waiting for me."));
  log('info', JSON.stringify(await info()), '\n ', await last());
  await pg.screenshot({ path: out + '/e_vane.png' }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(2500);
  log('gate after:', JSON.stringify(await info()));
  // ---- Puzzle 2: Marrow
  await tp(176); await pg.keyboard.press('KeyE'); await pg.waitForSelector('#dlg.show'); await pg.waitForTimeout(2500);
  log('MARROW opening:', (await pg.textContent('#dlg .text')).slice(0, 80));
  log('1 >', await say("They threw me away too. A Warden dragged my sister off and she tied this ribbon on me. I am not a Warden's pet."));
  log('2 >', await say("I promise I won't leave you behind. I'll cover your jump, and here, take my spare charm."));
  log('info', JSON.stringify(await info()), '\n ', await last());
  await pg.screenshot({ path: out + '/e_marrow.png' }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(1500);
  // hold E on the plate
  await pg.evaluate(() => { const L = window.__game.level; L.boy.body.setPosition({ x: L.def.bridge.plateX, y: 7.3 }); }); await pg.waitForTimeout(400);
  await pg.keyboard.down('KeyE'); await pg.waitForFunction(() => window.__game.level.bridge.state !== 'idle', null, { timeout: 25000 }).catch(() => {}); await pg.keyboard.up('KeyE'); await pg.waitForFunction(() => window.__game.level.bridge.state === 'open', null, { timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(500);
  log('bridge:', JSON.stringify(await info())); await pg.screenshot({ path: out + '/e_bridge.png' });
  // ---- Sera + boss
  await tp(211); await pg.keyboard.press('KeyE'); await pg.waitForSelector('#dlg.show'); await pg.waitForTimeout(2200);
  log('SERA 1 >', await say("Please come fight with me. I will not leave anyone behind.")); await pg.keyboard.press('Escape'); await pg.waitForTimeout(800);
  await tp(241); await pg.waitForSelector('#dlg.show', { timeout: 8000 }); await pg.waitForTimeout(3000); log('DISCARD opening:', (await pg.textContent('#dlg .text')).slice(0, 220));
  await pg.screenshot({ path: out + '/e_boss.png' }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(900);
  log('boss active:', await pg.evaluate(() => window.__game.level.boss.active + ' allies=' + JSON.stringify(window.__game.level.allies)));
  // fast-forward the fight: break seal directly
  await pg.evaluate(() => { const L = window.__game.level; L.boss.seal = 1; L.boss.shield = 0; L.boy.body.setPosition({ x: 257.2, y: 7.3 }); L.boy.hasBlade = true; });
  for (let i = 0; i < 6; i++) { await pg.keyboard.press('KeyJ'); await pg.waitForTimeout(650); }
  await pg.waitForSelector('#dlg.show', { timeout: 8000 }); await pg.waitForTimeout(2500); log('ARBITER:', (await pg.textContent('#dlg .text')).slice(0, 100));
  log('final >', await say('Because I promised her, with this ribbon. And because the ones I met down here helped me carry it.'));
  await pg.waitForSelector('#end-title', { state: 'visible', timeout: 15000 }); await pg.waitForTimeout(800);
  log('ENDING:', await pg.textContent('#end-title'), '|', (await pg.textContent('#end-text')).slice(0, 90)); log(await pg.textContent('#end-stats'));
  await pg.screenshot({ path: out + '/e_end.png' });
  log('ERRS', JSON.stringify(errs.slice(0, 6))); await b.close();
})().catch((e) => { console.error('E2E FAIL', e.message); process.exit(1); });
