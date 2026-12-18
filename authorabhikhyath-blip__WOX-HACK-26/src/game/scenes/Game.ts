import { Application } from 'pixi.js';
import { WorldView, Cam } from '../view/world';
import { Level, freshSnapshot, Flags } from '../sim/level';
import { severance as def } from '../levels/severance';
import { Controls, Actions } from '../systems/input';
import { settings, onSettingsChange } from '../settings';
import { layout, applyCss } from '../display';
import { Menus, dialogue, inspector } from '../ui/ui';
import { Skin } from '../view/skin';
import { saveSettings } from '../settings';
import { Tutor } from '../ui/tutor';
import { startOnboarding, needsOnboarding, ONBOARD_KEY } from '../ui/onboarding';
import story from '../../content/story.json';
import { sharedMemory } from '../ai/mind';
import { sfx, audioCtx, startAmbience, stopAmbience, setMood, setHeartbeat, loadSamples } from '../systems/audio';
import { cards, mindFor, resetRun, arbiterVerdict, Reply, Telemetry } from '../ai/mind';
import { DT } from '../sim/core';

type Mode = 'title' | 'play' | 'ended';
// hit-stop table (frames @60fps): weak -> climactic. Capped per second so rapid combos never feel laggy.
const HITSTOP: Record<string, number> = { hit: 3, kill: 6, hurt: 4, sealHit: 9, slam: 5 }; const HS_CAP = 14;
const STEP = 1000 / 60;

export class Game {
  segDeaths = 0; assist = 0; lastDeath: { cause: string; x: number } | null = null; prevDeathX = -1; slowT = 0; lastMemToast = 0; tutor!: Tutor; trauma = 0; punch = 0; wakeLock = 0; hsFrames = 0; hsT = 0; view!: WorldView; level!: Level; controls!: Controls; menus!: Menus; mode: Mode = 'title';
  holdSim = false; acc = 0; pending = { jumpPressed: false, jumpReleased: false, attackPressed: false, heavyPressed: false, hop: false, interact: false };
  story: { flags: Flags; deaths: number; startedAt: number; idle: number; talkedTo: Set<string> } = { flags: {}, deaths: 0, startedAt: 0, idle: 0, talkedTo: new Set() };
  cam: Cam = { x: 4, y: 5.05, zoom: 1.2, shake: 0 }; freeze = 0; talkingId: string | null = null; lastZoom = 1.2; t = 0; respawning = false; arbiterTimer = 0; endShown = false; bossHandled = false;

  constructor(public app: Application) {}

  init() {
    const canvas = this.app.canvas as HTMLCanvasElement; document.getElementById('game-container')!.appendChild(canvas);
    this.view = new WorldView(this.app, def); this.view.thunder = () => { if (this.mode === 'play') sfx.thunder(); }; this.relayout();
    this.controls = new Controls(() => canvas, (cx, cy) => ({ x: cx, y: cy }));
    this.menus = new Menus({ onPlay: () => this.beginRun(true), onResume: () => { this.acc = 0; }, openJournal: () => this.openJournal(), onQuit: () => { this.mode = 'title'; dialogue.close(); stopAmbience(); this.resetLevel(); }, onRestart: () => this.beginRun(false), applyDisplay: () => this.relayout() });
    this.menus.init(); { const col = document.getElementById('m-ctl')!; const b = document.createElement('button'); b.className = 'btn'; b.id = 'm-tour'; b.textContent = 'Guided tour'; b.dataset.nav = ''; col.parentElement!.insertBefore(b, col); b.onclick = () => { this.menus.closeAll(); localStorage.removeItem(ONBOARD_KEY); startOnboarding(() => this.controls.device, () => this.menus.showTitle()); }; }
    this.tutor = new Tutor(document.getElementById('ui')!); this.resetLevel(); this.menus.showTitle();
    window.addEventListener('resize', () => this.relayout()); onSettingsChange(() => { this.relayout(); if (settings.skin !== this.view.skin.loadedId) void this.view.setSkin(settings.skin); });
    void this.view.setSkin(settings.skin); void Skin.list().then((l) => this.menus.setSkins(l));
    window.addEventListener('keydown', (e) => { if (e.key === 'F4') { e.preventDefault(); this.view.debugBoxes = !this.view.debugBoxes; this.menus.toast(this.view.debugBoxes ? 'Hit boxes on' : 'Hit boxes off'); } });
    window.addEventListener('keydown', async (e) => { if (e.key !== 'F3') return; e.preventDefault(); const l = ['procedural', ...(await Skin.list()).map((s) => s.id)]; const i = l.indexOf(settings.skin); settings.skin = l[(i + 1) % l.length]; saveSettings(); this.menus.syncSettings(); this.menus.toast('Character style: ' + settings.skin); });
    void (navigator as any).getBattery?.().then((bt: any) => { if (!bt.charging && bt.level < 0.6 && !settings.saver) window.setTimeout(() => this.menus.toast('On battery? Settings has a Battery saver'), 6000); }).catch(() => {});
    this.app.ticker.add((tk) => this.frame(Math.min(tk.deltaMS, 100)));
  }
  /** Battery saver caps the render loop at 30 fps (the 60 Hz simulation still catches up, so gameplay is unchanged). */
  private applyPower() { this.app.ticker.maxFPS = settings.saver ? 30 : 0; }
  relayout() { this.applyPower(); const l = layout(); this.app.renderer.resize(l.W, l.H); applyCss(this.app.canvas as HTMLCanvasElement); this.view.resize(l.W, l.H); this.view.applyFilters(); }
  resetLevel(flags: Flags = {}) { this.level = new Level(def, freshSnapshot(), flags); this.cam.x = this.level.boy.pos.x; }

  beginRun(prologue: boolean) {
    resetRun(); this.story = { flags: {}, deaths: 0, startedAt: performance.now(), idle: 0, talkedTo: new Set() }; this.resetLevel(); this.mode = 'play'; this.endShown = false; this.bossHandled = false; this.arbiterTimer = 0; this.tutor.reset();
    const start = () => { this.mode = 'play'; this.story.startedAt = performance.now(); this.acc = 0; audioCtx(); void loadSamples(); startAmbience(); this.view.wake(); this.wakeLock = 1.25; this.lastZoom = 1.65; const z = def.zones[0]; this.menus.zoneCard(z.name, z.objective); };
    const go = () => { if (needsOnboarding()) { this.holdSim = true; this.controls.enabled = false; startOnboarding(() => this.controls.device, () => { this.holdSim = false; this.controls.enabled = true; start(); }); } else start(); };
    this.mode = 'play'; if (prologue) this.menus.cine.play(go); else go();
  }

  // ------------------------------------------------------------------ codex, whispers, journal (player-psychology layer)
  private codex(): { endings: string[]; echoes: string[] } { try { return { endings: [], echoes: [], ...JSON.parse(localStorage.getItem('wox.codex.v1') || '{}') }; } catch { return { endings: [], echoes: [] }; } }
  private saveCodex(f: (c: { endings: string[]; echoes: string[] }) => void) { const c = this.codex(); f(c); localStorage.setItem('wox.codex.v1', JSON.stringify(c)); }
  private whisper(): string {
    const w = story.whispers as Record<string, string[]>; const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)]; const cause = this.lastDeath?.cause ?? '';
    const map: Record<string, string> = { unmaking: 'wall', fall: 'fall', bell: 'bell', stalker: 'stalker', rubble: 'rubble', erasure: 'erasure' };
    let line = this.story.deaths <= 1 ? pick(w.first) : pick(w[map[cause]] ?? w.retry);
    if (this.lastDeath && this.prevDeathX >= 0 && this.lastDeath.x > this.prevDeathX + 3) line = pick(w.further) + '\n' + line;     // progress framing: failure shown as growth
    if (this.assist > 0 && settings.assist) line += '\nThe static slows a little.';
    return line;
  }
  private openJournal() {
    const got = new Set(String(this.level.flags.echoes ?? '').split(',').filter(Boolean)); const cx = this.codex();
    this.menus.showJournal(story.echoes.map((e) => ({ title: e.title, text: e.text, got: got.has(e.id) })), ['vane', 'marrow', 'sera'].map((id) => ({ name: cards[id].name, trust: mindFor(id).trust, color: cards[id].color })),
      sharedMemory.get().slice(-6).map((e) => `${e.npc}: ${e.text}`), `Endings seen ${cx.endings.length}/3 · Echoes found across all runs ${cx.echoes.length}/${story.echoes.length}`);
  }

  // ------------------------------------------------------------------ telemetry & talking
  private puzzleState(): string {
    const L = this.level, x = L.boy.pos.x;
    if (x < 95) return `mirror_gate:${L.flags.gateOpen ? 'open' : 'locked'}`;
    if (x >= 213 && x < 238 && L.def.hourglass) return `inverted_hourglass:lethal_lane=${L.hg.phase ? 'raised' : 'ground'}${L.hg.warn ? ' (about to flip)' : ''}`;
    if (x < 200) return `bridge:${L.bridge.state}${L.marrow.failed ? ' (marrow cut the rope)' : ''}`;
    return `seal:${L.boss.active ? 'fight shield=' + L.boss.shield.toFixed(0) : 'sealed'}`;
  }
  telemetry = (): Telemetry => ({ player_hp: Math.round(this.level.boy.hp), distance_to_static_wall: this.level.gap, deaths_count: this.story.deaths, current_puzzle_state: this.puzzleState(), zone: this.level.zoneName, maskCorrect: this.level.maskCorrect });

  private nearestNpc(): string | null {
    const L = this.level; let best: string | null = null, bd = 1e9; const bx = L.boy.pos.x;
    for (const n of L.def.npcs) { if (n.id === 'discard') continue; const d = Math.abs(n.x - bx); if (d < n.talkRange && d < bd && (n.id !== 'marrow' || bx > 160)) { bd = d; best = n.id; } }
    return best;
  }
  talk(id: string, opts: Partial<{ opening: string; emotion: any; placeholder: string; onClose: () => void; onReply: (r: Reply, t: string) => void; chips: string[] }> = {}) {
    const mind = mindFor(id); this.talkingId = id; this.story.talkedTo.add(id); if (id === 'marrow') this.level.flags.metMarrow = true; this.level.inDialogue = true;
    const first = !mind.st.met; const opening = opts.opening ?? (first ? cards[id].opening : `${cards[id].name} turns toward you. The static hums behind you.`);
    dialogue.open(mind, this.telemetry, () => { this.talkingId = null; this.level.inDialogue = false; this.acc = 0; opts.onClose?.(); }, {
      opening, emotion: opts.emotion ?? (id === 'marrow' ? 'panicked' : 'cynical'), placeholder: opts.placeholder, chips: opts.chips,
      onReply: (r, text) => { this.onNpcReply(id, r); opts.onReply?.(r, text); },
    });
  }
  private onNpcReply(id: string, r: Reply) {
    const L = this.level; const mind = mindFor(id); const msg = L.applyWorldAction(id, r.world_action, mind.trust);
    if (id === 'marrow') L.setMarrowTrust(mind.trust, r.trust_delta);
    if (r.memory_entry && performance.now() - this.lastMemToast > 6000) { this.lastMemToast = performance.now(); window.setTimeout(() => this.menus.toast(`${cards[id].name} will remember that`), 1800); }
    if (r.world_action !== 'NONE') this.menus.toast(msg || r.world_action.replace('_', ' '));
    else if (r.trust_delta >= 15) this.menus.toast(`${cards[id].name} trusts you more`);
    else if (r.trust_delta <= -15) this.menus.toast(`${cards[id].name} flinches`);
    if (id === 'marrow' && L.marrow.failed && r.trust_delta < 0) this.menus.toast('The rope is cut');
    if (id === 'vane' && mind.trust >= 50) L.allies.vane = true; if (id === 'sera' && mind.trust >= 50 && r.world_action === 'JOIN_BOSS_FIGHT') L.allies.sera = true; if (id === 'marrow' && mind.trust >= 60) L.allies.marrow = true;
  }

  // ------------------------------------------------------------------ main frame
  frame(dtMs: number) {
    if (this.slowT > 0) { this.slowT -= dtMs / 1000; dtMs *= 0.35; }
    this.t += dtMs; const a = this.controls.poll(); const L = this.level; const blocked = this.menus.blocking;
    if (a.inspectorPressed) inspector.toggle();
    if (a.helpPressed && !blocked && this.mode === 'play') { this.menus.open(this.menus.ctl); }
    if (a.journalPressed && !blocked && this.mode === 'play') this.openJournal();
    if (this.mode === 'title') { this.cam.x = 4 + Math.sin(this.t / 4000) * 2.5; this.cam.y = 5.05; this.cam.zoom = 1.1 + Math.sin(this.t / 9000) * 0.03; this.view.update(L, this.cam, dtMs / 1000, null, { wallGap: 99 }); return; }
    if (a.pausePressed && !blocked && this.mode === 'play' && !this.respawning) { this.menus.showPause(); }
    if (!blocked && this.mode === 'play') this.menus.tipText(this.tutor.cur ? null : this.promptText());
    else this.menus.tipText(null);
    if (this.freeze > 0) this.freeze--;
    else if (this.mode === 'play' && !this.holdSim && !this.menus.cine.el.classList.contains('show')) {
      const live = !this.menus.blocking || dialogue.active; // world keeps ticking during dialogue (static never rests)
      if (live) {
        const inDlg = dialogue.active; this.pending.jumpPressed ||= a.jumpPressed && !inDlg; this.pending.jumpReleased ||= a.jumpReleased; this.pending.attackPressed ||= a.attackPressed && !inDlg; this.pending.heavyPressed ||= !!a.heavyPressed && !inDlg; this.pending.hop ||= a.hop && !inDlg; this.pending.interact ||= a.interactPressed && !inDlg;
        this.acc = Math.min(this.acc + dtMs, 100); if (this.wakeLock > 0) this.wakeLock -= dtMs / 1000;
        while (this.acc >= STEP) {
          const s: Actions = inDlg || this.wakeLock > 0 ? this.idleActions() : { ...a, jumpPressed: this.pending.jumpPressed, jumpReleased: this.pending.jumpReleased, attackPressed: this.pending.attackPressed, heavyPressed: this.pending.heavyPressed, hop: this.pending.hop };
          this.pending = { jumpPressed: false, jumpReleased: false, attackPressed: false, heavyPressed: false, hop: false, interact: false }; L.step(s); this.acc -= STEP; this.handleEvents();
          if (this.mode !== 'play') break;
        }
        if (!inDlg && a.interactPressed) this.interact();
      }
    }
    this.afterStep(dtMs / 1000, a);
  }
  private idleActions(): Actions { return { sprintHeld: false, heavyPressed: false, x: 0, down: false, up: false, hop: false, interactHeld: false, grabHeld: false, throwPressed: false, aimStick: null, jumpHeld: false, jumpPressed: false, jumpReleased: false, attackPressed: false, interactPressed: false, commandPressed: false, pausePressed: false, inspectorPressed: false, helpPressed: false, journalPressed: false, aim: null }; }

  private promptText(): string | null {
    const L = this.level; const b = L.boy; if (b.dead || dialogue.active) return null; const bx = b.pos.x; const c = this.controls;
    if (!L.flags.gateOpen && bx > 85 && bx < 92) { let near = false; L.def.gate.masks.forEach((mx) => { if (Math.abs(bx - mx) < 0.9) near = true; }); if (near) return `[${c.glyph('interact')}] touch the mask`; }
    { const d = L.def.bridge; if (!L.flags.bridgeOpen && !L.marrow.failed && Math.abs(bx - d.plateX) < 3) return L.marrow.holding ? `HOLD [${c.glyph('interact')}] on the lever (${Math.round(Math.min(1, L.bridge.hold / 1.0) * 100)}%)` : 'Marrow will not hold his lever yet. Speak to him from the ledge'; }
    const id = this.nearestNpc(); if (id) return `[${c.glyph('talk')}] speak to ${cards[id].name}`;
    return null;
  }
  private interact() { const L = this.level; if (L.boy.dead) return; if (L.interact()) return;
    if (!L.flags.bridgeOpen && !L.marrow.failed && L.marrow.holding && Math.abs(L.boy.pos.x - L.def.bridge.plateX) < 1.4) return;   // at the lever, E means HOLD, not talk
    const id = this.nearestNpc(); if (id) this.talk(id); }

  private handleEvents() {
    const L = this.level; const ev = L.events.splice(0);
    for (const e of ev) { this.view.handle(e, L); this.tutor.note(e); const hs = HITSTOP[e.t]; if (hs) this.hitstop(hs); this.addTrauma(e.t); }
    for (const e of ev) switch (e.t) {
      case 'jump': sfx.jump(); break; case 'land': if (e.v > 3) sfx.land(e.v); break; case 'step': sfx.step(); break; case 'swing': sfx.swing(); break; case 'dash': sfx.dash(); break;
      case 'noStamina': this.menus.flashStamina(); sfx.deny(); break; case 'exhausted': this.menus.toast('Winded. Catch your breath'); sfx.deny(); break;
      case 'slam': sfx.rubble(); this.punch = 0.06; break; case 'hgFlip': sfx.chime(0.5); break;
      case 'hit': sfx.hit(); break; case 'kill': sfx.hit(); this.punch = 0.05; break;
      case 'hurt': sfx.hurt(); if (L.boy.hp > 0 && L.boy.hp <= 25) this.slowT = 0.6; break;   // clutch moment: brief slow-motion when you survive on a sliver
      case 'die': sfx.die(); setHeartbeat(0); this.story.deaths++; this.segDeaths++; this.assist = settings.assist ? Math.min(3, Math.floor(this.segDeaths / 2)) : 0; this.lastDeath = { cause: e.cause, x: L.boy.pos.x }; break;
      case 'pickup': sfx.pickup(); this.menus.toast('The chipped blade'); break; case 'lantern': sfx.lantern(); this.menus.toast('A lantern remembers you'); this.segDeaths = 0; this.assist = 0; this.prevDeathX = -1; break;
      case 'echo': { sfx.pickup(); const ed = story.echoes.find((q) => q.id === e.id); if (ed) { this.menus.echoCaption(ed.title, ed.text); this.saveCodex((c) => { if (!c.echoes.includes(e.id)) c.echoes.push(e.id); }); } break; }
      case 'chime': sfx.chime(0.8); break; case 'shatter': sfx.shatter(); break; case 'gate': sfx.gate(); this.menus.toast('The gate opens'); break;
      case 'maskWrong': sfx.maskWrong(); this.menus.toast('The static surges'); break; case 'maskRight': sfx.maskRight(); break; case 'bridge': sfx.bridge(); if (e.state === 'open') this.menus.toast('The bridge holds'); if (e.state === 'collapsed') this.menus.toast('The bridge falls'); break;
      case 'rubble': sfx.rubble(); break; case 'wind': sfx.gust(); break; case 'growl': sfx.growl(e.who); break; case 'wave': sfx.wave(); break; case 'sealHit': sfx.seal(); this.punch = 0.08; this.menus.toast(e.left > 0 ? `The Seal cracks (${e.left})` : 'The Seal breaks'); break;
      case 'zone': { const z = def.zones.find((q) => q.name === e.name); if (z && this.mode === 'play') this.menus.zoneCard(z.name, z.objective); break; }
      case 'wallHit': this.menus.toast('The static takes you'); break;
      case 'bossIntro': if (!this.bossHandled) { this.bossHandled = true; this.startBossIntro(); } break;
      case 'bossStart': sfx.chime(1.4); break;
      case 'arbiter': this.startArbiter(); break;
    }
  }

  private hitstop(frames: number) { const now = performance.now(); if (now - this.hsT > 1000) { this.hsT = now; this.hsFrames = 0; } if (this.hsFrames + frames > HS_CAP) return; this.hsFrames += frames; this.freeze = Math.max(this.freeze, frames); }
  /** Trauma model: shake = trauma^2, decays smoothly; impacts add (no per-hit reset pulse). */
  private addTrauma(t: string) { const add: Record<string, number> = { slam: 0.4, hit: 0.22, kill: 0.3, hurt: 0.45, chime: 0.16, sealHit: 0.7, die: 0.5, rubble: 0.2, shatter: 0.12, wave: 0.12, dash: 0.05, land: 0.03, gate: 0.35, bridge: 0.3, maskWrong: 0.5 }; if (add[t]) this.trauma = Math.min(1, this.trauma + add[t]); }

  // ------------------------------------------------------------------ boss + final lock
  private startBossIntro() {
    const L = this.level; const mind = mindFor('discard'); const open = mind.confrontation();
    this.menus.zoneCard('THE FIRST DISCARD', 'It remembers what you did.'); sfx.chime(1.6);
    this.talk('discard', { opening: open, emotion: 'hostile', placeholder: 'Answer it, or say nothing…', onClose: () => { L.allies.vane = mindFor('vane').trust >= 50; L.allies.marrow = mindFor('marrow').trust >= 60 && !L.marrow.failed; L.allies.sera = mindFor('sera').trust >= 50; L.startBoss();
      const names = [L.allies.vane && 'Vane', L.allies.marrow && 'Marrow', L.allies.sera && 'Sera'].filter(Boolean); if (names.length) this.menus.toast(`${names.join(', ')} stand with you`); else this.menus.toast('You stand alone'); } });
  }
  private startArbiter() {
    const L = this.level; this.story.idle += L.idleT; let answered = false;
    this.talk('discard', { opening: 'The Seal is open. One question remains: why do you refuse to be erased?', emotion: 'cynical', placeholder: 'Why do you refuse to be erased?', chips: ['I made a promise.', 'Because of the ones who helped me.', "I'm going back for her."],
      onReply: (_r, text) => { if (answered) return; answered = true; const trusts = { vane: mindFor('vane').trust, marrow: mindFor('marrow').trust, sera: mindFor('sera').trust };
        const v = arbiterVerdict(text, { trusts, deaths: this.story.deaths, marrowFailed: L.marrow.failed, idleSeconds: this.story.idle });
        window.setTimeout(() => { dialogue.close(); this.finish(v); }, 4200); } });
  }
  private finish(v: { ending: string; title: string; text: string; score: number }) {
    if (this.endShown) return; this.endShown = true; const L2 = this.level; this.mode = 'ended'; this.level.endGame(); sfx.chime(1.8); stopAmbience();
    const secs = Math.round((performance.now() - this.story.startedAt) / 1000);
    this.saveCodex((c) => { if (!c.endings.includes(v.ending)) c.endings.push(v.ending); }); const cx = this.codex(); const ech = L2.echoes.filter((e) => e.taken).length;
    window.setTimeout(() => this.menus.showEnd(`ENDING ${v.ending}: ${v.title}`, v.text, `Endings seen ${cx.endings.length}/3 · Echoes ${ech}/${L2.echoes.length} · ${secs}s · deaths ${this.story.deaths} · trust Vane ${mindFor('vane').trust} · Marrow ${mindFor('marrow').trust} · Sera ${mindFor('sera').trust}`), 800);
  }

  // ------------------------------------------------------------------ per-frame presentation
  private afterStep(dt: number, _a: Actions) {
    const L = this.level; const b = L.boy; Object.assign(this.story.flags, L.flags);
    if (L.needsRespawn && !this.respawning && this.mode === 'play') { this.respawning = true; this.menus.blackout(true, this.whisper()); if (this.lastDeath) this.prevDeathX = this.lastDeath.x; window.setTimeout(() => { this.story.idle += L.idleT; const next = new Level(def, L.snapshot(), this.story.flags, settings.assist ? this.assist : 0); this.level = next; this.cam.x = next.boy.pos.x; this.acc = 0; this.menus.blackout(false); this.respawning = false; }, 1500); }
    // camera: soft follow + lookahead; during a conversation it frames both speakers and pushes in slightly
    const tgt = b.dead && L.ragdoll[0] ? L.ragdoll[0].body.getPosition() : (b.prevX === 0 && b.prevY === 0 ? b.pos : b.lerpPos(Math.min(1, this.acc / STEP))); let look = b.dead ? 0 : b.facing * 2.6 + b.vx * 0.12; let zt = 1; for (const z of def.zoom) { if (tgt.x >= z.x) zt = z.z; } if (L.boss.active || L.boss.intro) zt = 0.72;
    let camTargetX = tgt.x + look;
    if (this.talkingId && !b.dead) { const n = def.npcs.find((q) => q.id === this.talkingId); if (n && Math.abs(n.x - b.pos.x) < 16) { camTargetX = (b.pos.x + n.x) / 2; zt *= 1.1; } }
    this.lastZoom += (zt - this.lastZoom) * Math.min(1, dt * 1.4); this.punch *= Math.max(0, 1 - dt * 7);
    this.cam.x += (camTargetX - this.cam.x) * Math.min(1, dt * 4.5); const ty = 5.05 + Math.max(-3, Math.min(3, (tgt.y - 7.4) * 0.55)); this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 3); this.cam.zoom = this.lastZoom + this.punch;
    this.trauma = Math.max(this.trauma, Math.min(1, L.shake * 0.8)); this.trauma = Math.max(0, this.trauma - dt * 1.15); this.cam.shake = this.trauma * this.trauma * 3.2 * settings.shake;
    this.view.alpha = Math.min(1, this.acc / STEP); this.view.update(L, this.cam, dt, this.talkingId, { wallGap: L.gap });
    this.tutor.update(L, this.controls, this.t / 1000, (performance.now() - this.story.startedAt) / 1000 - (this.wakeLock > 0 ? 0 : 0), b.crouching, this.story.talkedTo.size > 0, this.mode === 'play' && !this.menus.blocking && this.wakeLock <= 0);
    this.menus.setStatic(L.gap, this.mode === 'play');
    this.menus.setJourney(b.pos.x / def.boss.sealX, L.lanternLit, `ECHOES ${L.echoes.filter((e) => e.taken).length}/${L.echoes.length}`);
    // HUD + audio mood
    const frac = b.hp / b.maxHp; this.menus.setHealth(frac, this.mode === 'play' && (frac < 0.999 || b.invuln > 0), b.stamina / b.maxStamina, b.exhausted); this.menus.setPressure(1 - L.gap / 22);
    setMood({ wall: Math.max(0, 1 - L.gap / 26), tension: Math.max(0, 1 - L.gap / 14) + (L.boss.active ? 0.6 : 0), wind: L.windActive ? 1 : 0 });
    if (this.mode === 'play') setHeartbeat(frac < 0.3 && !b.dead ? 92 : 0);
    void DT;
  }
}
