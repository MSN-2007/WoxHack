// Browser check: typed text is visible, and every reply explains the trust change.  node tools/dialog-check.cjs [outDir]
const pw = require('playwright');
(async () => {
  const out = process.argv[2] || '.'; const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pg.goto('http://localhost:8080'); await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('wox.onboarded.v2', '1'); }); await pg.reload(); await pg.waitForTimeout(2500);
  await pg.evaluate(async () => { const s = await import('/src/game/settings.ts'); s.settings.brain = 'offline'; s.saveSettings(); });
  await pg.click('#m-play'); await pg.waitForTimeout(600); for (let i = 0; i < 12; i++) { const ready = await pg.evaluate(() => window.__game.mode === 'play' && !document.querySelector('.cine.show') && window.__game.wakeLock <= 0); if (ready) break; await pg.keyboard.press('Space'); await pg.waitForTimeout(700); }
  await pg.evaluate(() => { const g = window.__game; g.level.boy.body.setPosition({ x: 80, y: 7.3 }); g.level.wallX = 0; }); await pg.waitForTimeout(800); await pg.keyboard.press('KeyE'); await pg.waitForSelector('#dlg.show'); await pg.fill('#dlg input', 'please let me through'); await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => document.querySelector('#dlg .why.show'), null, { timeout: 20000 }); await pg.waitForTimeout(500);
  const why = await pg.textContent('#dlg .why'); console.log('WHY:', why);
  await pg.click('#dlg input'); await pg.keyboard.type('typed text visible'); const col = await pg.evaluate(() => { const i = document.querySelector('#dlg input'); const c = getComputedStyle(i); return [c.color, c.backgroundColor, i.value]; }); console.log('INPUT', JSON.stringify(col));
  await pg.screenshot({ path: out + '/dialog_check.jpg', type: 'jpeg', quality: 80 }); await b.close();
})();
