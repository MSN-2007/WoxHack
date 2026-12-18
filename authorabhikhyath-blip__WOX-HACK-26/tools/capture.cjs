// Captures key-moment screenshots + deterministic animation GIFs for the progress showcase.
// Usage:  npm run dev   (in one terminal)   then   node tools/capture.cjs   (needs: npm i -D playwright-core, Chrome installed, ffmpeg on PATH for GIFs)
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const OUT = path.resolve(__dirname, '..', 'docs'); const SHOTS = path.join(OUT, 'screenshots'); const MEDIA = path.join(OUT, 'media'); const TMP = path.join(require('os').tmpdir(), 'sev_frames');
fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(MEDIA, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
const URL = process.env.GAME_URL || 'http://localhost:8080';

(async () => {
  let browser; const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  try { browser = await pw.chromium.launch({ args }); } catch { browser = await pw.chromium.launch({ channel: 'chrome', args }); }
  const pg = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message.slice(0, 300))); pg.on('console', (m) => { if (m.type() === 'error' && !/AudioContext|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const wait = (ms) => pg.waitForTimeout(ms); let n = 0; const shot = async (name) => { n++; const f = `${String(n).padStart(2, '0')}_${name}.jpg`; await pg.screenshot({ path: path.join(SHOTS, f), type: 'jpeg', quality: 88 }); console.log('shot', f); };
  const key = (code, down) => pg.evaluate(([c, d]) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })), [code, down]);
  const tap = async (code) => { await key(code, true); await adv(2); await key(code, false); };
  const adv = (k = 1) => pg.evaluate((k) => { const g = window.__game; for (let i = 0; i < k; i++) g.frame(1000 / 60); g.app.render(); }, k);
  const tp = (x, y = 7.3) => pg.evaluate(([x, y]) => { const g = window.__game; const L = g.level; L.boy.body.setPosition({ x, y }); L.boy.body.setLinearVelocity({ x: 0, y: 0 }); L.wallX = x - 44; g.cam.x = x; }, [x, y]);
  const stopLoop = () => pg.evaluate(() => { window.__game.app.ticker.stop(); });
  const clip = async (name, frames, per, fn, fps = 16) => { fs.readdirSync(TMP).forEach((f) => fs.unlinkSync(path.join(TMP, f))); for (let i = 0; i < frames; i++) { if (fn) await fn(i); await adv(per); await pg.screenshot({ path: path.join(TMP, `f${String(i).padStart(3, '0')}.png`) }); }
    try { execSync(`ffmpeg -y -loglevel error -framerate ${fps} -i "${TMP}/f%03d.png" -vf "scale=560:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48[p];[b][p]paletteuse=dither=bayer:bayer_scale=5" "${path.join(MEDIA, name + '.gif')}"`); console.log('gif', name, (fs.statSync(path.join(MEDIA, name + '.gif')).size / 1e6).toFixed(1) + 'MB'); } catch (e) { console.log('ffmpeg unavailable: skipped gif', name); } };

  await pg.goto(URL); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await wait(3000);
  await shot('title');
  await pg.click('#m-play'); await wait(2200); await shot('prologue_rain_and_lanterns'); await wait(11500); await shot('prologue_the_ribbon');
  await pg.keyboard.press('Space'); await wait(900); await shot('how_to_play');
  await pg.click('#howto-btn'); await wait(250); await shot('wake_up');
  await wait(2800); await shot('hint_move');
  await pg.evaluate(async () => { const s = await import('/src/game/settings.ts'); s.settings.brain = 'offline'; });
  // --- deterministic section (render loop paused; we step the sim)
  await stopLoop();
  await tp(6.4); await adv(40); await wait(900); await shot('hint_jump_teach_the_low_wall');
  await tp(4); await adv(30); await clip('anim_run_jump_land', 44, 2, async (i) => { if (i === 2) await key('KeyD', true); if (i === 14) await key('Space', true); if (i === 22) await key('Space', false); if (i === 36) await key('KeyD', false); });
  await key('KeyD', false);
  // shards crossing + hint
  await tp(12.3); await adv(10); await key('KeyD', true); for (let i = 0; i < 30; i++) { await adv(2); const x = await pg.evaluate(() => window.__game.level.boy.pos.x); if (x > 14.3 && x < 14.9) { await key('Space', true); await adv(6); await key('Space', false); } if (x > 17) break; } await key('KeyD', false); await wait(500); await shot('shards_crumble_do_not_stop');
  // blade pickup + stalker
  await pg.evaluate(() => { window.__game.level.boy.hasBlade = false; }); await tp(39.5); await adv(10); await key('KeyD', true); await adv(24); await key('KeyD', false); await adv(4); await wait(700); await shot('blade_found_hint');
  await pg.evaluate(() => { const L = window.__game.level; L.boy.hasBlade = true; }); await tp(47); await adv(5);
  await pg.evaluate(() => { const L = window.__game.level; const s = L.stalkers[0]; s.body.setPosition({ x: 51.4, y: s.body.getPosition().y }); s.state = 'chase'; s.dir = -1; L.boy.facing = 1; });
  let slashed = false;
  await clip('anim_blade_slash_hitstop', 36, 2, async (i) => { const d = await pg.evaluate(() => { const L = window.__game.level; const s = L.stalkers[0]; return s ? Math.abs(s.body.getPosition().x - L.boy.pos.x) : 9; }); if (!slashed && d < 2.1) { slashed = true; await tap('KeyJ'); } });
  await adv(6); await shot('blade_slash_sparks');
  // Vane (real cloud AI)
  await pg.evaluate(async () => { const s = await import('/src/game/settings.ts'); s.settings.brain = 'auto'; });
  await pg.evaluate(() => window.__game.app.ticker.start()); await tp(80); await wait(600); await shot('vane_waiting_by_the_mirror_gate');
  await pg.keyboard.press('KeyE'); await pg.waitForSelector('#dlg.show'); await wait(5500);
  const say = async (t, ms = 30000) => { await pg.fill('#dlg input', t); await pg.keyboard.press('Enter'); await pg.waitForFunction(() => !document.querySelector('#dlg .think'), null, { timeout: ms }); await wait(3200); };
  await shot('vane_opening_unscripted_conversation'); await say('please open the gate'); await say('The Festival is every three years, at midnight. You lied.'); await shot('vane_caught_in_his_lie');
  await pg.keyboard.press('F2'); await wait(500); await shot('npc_brain_inspector_live'); await pg.keyboard.press('F2'); await pg.keyboard.press('Escape'); await wait(2500); await shot('mirror_gate_opens');
  await pg.evaluate(async () => { const s = await import('/src/game/settings.ts'); s.settings.brain = 'offline'; });
  // bells + dash
  await stopLoop(); await tp(101); await adv(10);
  await pg.evaluate(() => window.__game.app.ticker.start()); await wait(1400); await shot('hint_dash_bells'); await stopLoop();
  await clip('anim_dash_through_bells', 44, 2, async (i) => { if (i === 0) await key('KeyD', true); if (i === 12 || i === 26) await tap('ShiftLeft'); });
  await key('KeyD', false);
  // wind
  await pg.evaluate(() => window.__game.app.ticker.start()); await tp(139); await pg.evaluate(() => { window.__game.level.time = 0; }); await wait(1200); await key('KeyS', true); await wait(1500); await shot('erasure_wind_crouch_to_anchor'); await key('KeyS', false);
  // Marrow + bridge
  await pg.evaluate(() => window.__game.app.ticker.start()); await tp(176); await wait(500); await pg.keyboard.press('KeyE'); await pg.waitForSelector('#dlg.show'); await wait(5500); await shot('marrow_paranoid_on_the_far_ledge');
  await say("They threw me away too. A Warden dragged my sister off and she tied this ribbon on me. I'm not a Warden's pet."); await say("I promise I won't leave you behind. I'll cover your jump, and here, take my spare charm."); await shot('marrow_trust_rises'); await pg.keyboard.press('Escape'); await wait(800);
  await pg.evaluate(() => { const L = window.__game.level; L.boy.body.setPosition({ x: L.def.bridge.plateX, y: 7.3 }); }); await wait(500); await key('KeyE', true); await wait(1900); await shot('hold_the_lever_together'); await wait(1800); await key('KeyE', false); await shot('bridge_extends');
  // Sera, boss, arbiter
  await tp(211); await wait(500); await shot('sera_the_blindfolded_scholar'); await pg.evaluate(() => window.__game.app.ticker.start());
  await tp(241); await pg.waitForSelector('#dlg.show', { timeout: 8000 }); await wait(9000); await shot('first_discard_quotes_your_choices'); await pg.keyboard.press('Escape'); await wait(1500); await shot('boss_shockwaves_and_seal');
  await pg.evaluate(() => { const L = window.__game.level; L.boss.seal = 1; L.boss.shield = 0; L.boy.body.setPosition({ x: 257.2, y: 7.3 }); L.boy.hasBlade = true; });
  for (let i = 0; i < 5; i++) { await pg.keyboard.press('KeyJ'); await wait(500); } await pg.waitForSelector('#dlg.show', { timeout: 8000 }); await wait(2500); await shot('the_arbiter_asks_why_do_you_refuse_to_be_erased');
  await say('Because I promised her with this ribbon, and because of the ones who helped me carry it.'); await pg.waitForSelector('#end-title', { state: 'visible', timeout: 15000 }); await wait(1500); await shot('ending_chosen_by_your_run');
  // death, pause, settings
  await pg.reload(); await wait(2500); await pg.evaluate(() => localStorage.setItem('wox.onboarded.v2', '1')); await pg.click('#m-play'); await wait(400); await pg.keyboard.press('Space'); await wait(1500);
  await pg.evaluate(() => { const g = window.__game; g.level.wallX = g.level.boy.pos.x - 0.2; }); await wait(700); await shot('the_static_takes_you_death'); await wait(3400); await shot('respawn_at_the_lantern');
  await pg.keyboard.press('Escape'); await wait(500); await shot('pause_menu'); await pg.click('#p-set'); await wait(500); await shot('settings_resolution_audio_devices_brain');
  console.log('ERRS', JSON.stringify(errs.slice(0, 5))); await browser.close();
})().catch((e) => { console.error('CAPTURE FAIL', e.message); process.exit(1); });
