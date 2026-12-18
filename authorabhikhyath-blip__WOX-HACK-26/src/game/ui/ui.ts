import { settings, saveSettings } from '../settings';
import { Mind, Reply, Telemetry, Emotion, resetRun, sharedMemory } from '../ai/mind';
import story from '../../content/story.json';
import { sfx, applyVolume, applySink, audioCtx } from '../systems/audio';
import { speak, stopSpeaking, listenOnce, sttSupported, listDevices, unlockDeviceLabels, ttsSupported } from '../systems/voice';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const root = () => $('#ui');
export interface Hooks { openJournal?(): void; onPlay(): void; onResume(): void; onQuit(): void; onRestart(): void; applyDisplay(): void }

// ---------------------------------------------------------------- gamepad navigation for DOM overlays
class PadNav {
  private idx = 0; private prev: boolean[] = []; private rep = 0; private active: HTMLElement | null = null;
  onBack: (() => void) | null = null; onX: (() => void) | null = null;
  constructor() { const loop = () => { this.tick(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  setActive(el: HTMLElement | null) { this.active = el; this.idx = 0; this.mark(); }
  items(): HTMLElement[] { return this.active ? Array.from(this.active.querySelectorAll<HTMLElement>('[data-nav]')).filter((e) => !(e as HTMLButtonElement).disabled && e.offsetParent !== null) : []; }
  mark() { this.items().forEach((e, i) => e.classList.toggle('nav-focus', i === this.idx)); }
  private tick() {
    if (!this.active) return;
    const gp = (navigator.getGamepads?.() ?? []).find(Boolean); if (!gp) return;
    const b = gp.buttons.map((x) => x.pressed); const edge = (i: number) => b[i] && !this.prev[i];
    const ay = gp.axes[1] ?? 0, ax = gp.axes[0] ?? 0; this.rep = Math.max(0, this.rep - 1);
    const up = edge(12) || (ay < -0.6 && this.rep === 0), dn = edge(13) || (ay > 0.6 && this.rep === 0);
    const lf = edge(14) || (ax < -0.6 && this.rep === 0), rt = edge(15) || (ax > 0.6 && this.rep === 0);
    const its = this.items(); if (!its.length) { this.prev = b; return; }
    if (up || dn || lf || rt) this.rep = 12;
    const cur = its[Math.min(this.idx, its.length - 1)];
    if (up || dn) { this.idx = (this.idx + (dn ? 1 : -1) + its.length) % its.length; this.mark(); sfx.select(); }
    if (lf || rt) {
      if (cur instanceof HTMLInputElement && cur.type === 'range') { cur.value = String(Number(cur.value) + (rt ? 1 : -1) * Number(cur.step || 0.05)); cur.dispatchEvent(new Event('input')); }
      else if (cur instanceof HTMLSelectElement) { cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + (rt ? 1 : -1))); cur.dispatchEvent(new Event('change')); }
      else if (its.length > 1 && cur.classList.contains('chip')) { this.idx = (this.idx + (rt ? 1 : -1) + its.length) % its.length; this.mark(); sfx.select(); }
    }
    if (edge(0)) { const c = its[Math.min(this.idx, its.length - 1)]; if (c instanceof HTMLInputElement && c.type === 'text') c.focus(); else c.click(); }
    if (edge(1)) this.onBack?.();
    if (edge(2)) this.onX?.();
    this.prev = b;
  }
}
export const padNav = new PadNav();

// ---------------------------------------------------------------- portrait: two glowing eyes (the boy's eyes are the series' motif)
export function drawFace(c: HTMLCanvasElement, _color: string, emo: Emotion, talking = false) {
  c.width = 120; c.height = 120; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 120, 120);
  const g = x.createRadialGradient(60, 60, 4, 60, 60, 70); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 120, 120);
  x.shadowColor = '#fff'; x.shadowBlur = 18; x.fillStyle = '#fff';
  const eye = (cx: number, cy: number, rx: number, ry: number, lid = 0, tilt = 0) => { x.save(); x.translate(cx, cy); x.rotate(tilt); x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); x.fill(); if (lid) { x.shadowBlur = 0; x.fillStyle = '#000'; x.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 2 * lid + 2); x.fillStyle = '#fff'; x.shadowBlur = 18; } x.restore(); };
  const blink = talking ? 0 : 0; void blink;
  if (emo === 'cynical') { eye(40, 56, 11, 14, 0.45); eye(80, 56, 11, 14, 0.45); }
  else if (emo === 'panicked') { eye(40, 54, 13, 19); eye(80, 54, 13, 19); x.shadowBlur = 0; x.fillStyle = '#000'; x.beginPath(); x.arc(40, 54, 4, 0, 7); x.arc(80, 54, 4, 0, 7); x.fill(); }
  else if (emo === 'respectful') { eye(40, 58, 11, 12); eye(80, 58, 11, 12); }
  else if (emo === 'hostile') { eye(40, 58, 12, 11, 0.3, 0.35); eye(80, 58, 12, 11, 0.3, -0.35); }
  else { eye(40, 56, 14, 17); eye(80, 56, 14, 17); x.shadowBlur = 0; x.fillStyle = '#000'; x.beginPath(); x.arc(44, 50, 3, 0, 7); x.arc(84, 50, 3, 0, 7); x.fill(); }
  if (talking) { x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(48, 100, 24, 2); }
}

// ---------------------------------------------------------------- Brain Inspector (judges verify the AI is live, not scripted)
class Inspector {
  el!: HTMLElement; shown = false; status = ''; tele: Telemetry | null = null; mind: Mind | null = null; reply: Reply | null = null;
  init() {
    this.el = document.createElement('div'); this.el.id = 'insp'; root().appendChild(this.el);
    fetch('/api/status').then((r) => r.json()).then((j) => { this.status = j.keyPresent ? `Cloud: OpenRouter free models ✔  ${j.models.slice(0, 3).join(' · ')}` : 'No API key → offline brain'; this.render(); }).catch(() => { this.status = 'proxy unreachable → offline brain'; this.render(); });
  }
  toggle() { this.shown = !this.shown; this.el.style.display = this.shown ? 'block' : 'none'; if (this.shown) this.render(); }
  set(m: Mind | null, r: Reply | null, t: Telemetry | null) { this.mind = m; this.reply = r; this.tele = t ?? this.tele; if (this.shown) this.render(); }
  render() {
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!)); const m = this.mind, r = this.reply, t = this.tele;
    this.el.innerHTML = `<div style="letter-spacing:.35em;font-size:12px">NPC BRAIN INSPECTOR <span class="hint">(F2)</span></div><div class="hint">${esc(this.status || 'checking brain…')}</div>` +
      (t ? `<b>Live telemetry → prompt</b><pre>player_hp: ${t.player_hp}\ndistance_to_static_wall: ${Math.round(t.distance_to_static_wall)} m\ndeaths_count: ${t.deaths_count}\ncurrent_puzzle_state: ${esc(t.current_puzzle_state)}</pre>` : '') +
      (m ? `<b>${esc(m.card.name)} · trust meter</b><span class="k">${m.trust}/100</span><span class="meter"><i style="width:${m.trust}%"></i></span>` : '<div class="hint" style="margin-top:8px">Speak to an NPC to see its mind.</div>') +
      (r ? `<b>Last structured reply</b><pre><span class="k">provider</span> ${r.provider} · ${esc(r.model)} · ${r.ms} ms\n<span class="k">emotion</span> ${r.emotion}\n<span class="k">trust_delta</span> ${r.trust_delta >= 0 ? '+' : ''}${r.trust_delta}\n<span class="k">world_action</span> ${r.world_action}\n<span class="k">memory_entry</span> ${esc(r.memory_entry ?? 'null')}</pre>` : '') +
      `<b>Shared world memory</b><pre>${esc(sharedMemory.get().slice(-7).map((e) => `[${e.npc}] ${e.text}`).join('\n') || '— empty —')}</pre>` +
      (r ? `<b>Retrieved lore (only facts the NPC may use)</b><pre>- ${esc(r.retrieved.join('\n- '))}</pre><b>Raw model output</b><pre>${esc(r.raw.slice(0, 700))}</pre>` : '');
  }
}
export const inspector = new Inspector();

// ---------------------------------------------------------------- dialogue (whispered ribbon: portrait eyes, streamed text, thought-chips, voice)
export interface DlgOpts { opening: string; emotion?: Emotion; placeholder?: string; onReply?: (r: Reply, text: string) => void; chips?: string[] }
class Dialogue {
  el!: HTMLElement; open_ = false; mind: Mind | null = null; busy = false; typing: number | null = null; full = ''; listen: { stop: () => void } | null = null;
  private getTele!: () => Telemetry; private onClose!: () => void; private opts!: DlgOpts;
  get active() { return this.open_; }
  init() {
    this.el = document.createElement('div'); this.el.id = 'dlg'; this.el.className = 'overlay';
    this.el.innerHTML = `<div class="panel"><canvas></canvas>
      <div><span class="name"></span><span class="role"></span><span class="trust hint"></span><div class="why"></div></div>
      <div class="text"></div>
      <div><div class="chips"></div>
      <div class="inrow" style="margin-top:8px"><input type="text" data-nav maxlength="220" placeholder="Speak freely…  (Enter)" /><button class="btn" data-nav data-send>Say</button><button class="btn" data-nav data-mic>🎤 Voice</button><button class="btn" data-nav data-close>Leave</button></div></div></div>`;
    root().appendChild(this.el);
    const inp = $<HTMLInputElement>('input', this.el);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.send(inp.value); inp.value = ''; } e.stopPropagation(); });
    $('[data-send]', this.el).onclick = () => { this.send(inp.value); inp.value = ''; };
    $('[data-close]', this.el).onclick = () => this.close(); $('[data-mic]', this.el).onclick = () => this.mic();
    window.addEventListener('keydown', (e) => { if (!this.open_) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } }, true);
    $('canvas', this.el).addEventListener('click', () => this.skip()); $('.text', this.el).addEventListener('click', () => this.skip());
    if (!sttSupported()) { const b = $('[data-mic]', this.el); b.setAttribute('disabled', 'true'); b.title = 'Speech recognition needs Chrome/Edge'; }
  }
  open(mind: Mind, getTele: () => Telemetry, onClose: () => void, opts: DlgOpts) {
    this.mind = mind; this.getTele = getTele; this.onClose = onClose; this.opts = opts; this.open_ = true; this.busy = false; this.el.classList.add('show');
    $('.name', this.el).textContent = mind.card.name; $('.role', this.el).textContent = mind.card.role.length > 44 ? mind.card.role.slice(0, 42).replace(/\s+\S*$/, '') + '…' : mind.card.role; $<HTMLInputElement>('input', this.el).placeholder = opts.placeholder ?? 'Speak freely…  (Enter)';
    $('.why', this.el).classList.remove('show'); this.trustUI(); this.chips(opts.chips ?? mind.chips()); padNav.setActive(this.el); padNav.onBack = () => this.close(); padNav.onX = () => this.mic(); inspector.set(mind, mind.last, null);
    this.say(opts.opening, opts.emotion ?? 'cynical'); sfx.confirm();
  }
  close() { if (!this.open_) return; this.open_ = false; this.el.classList.remove('show'); (document.activeElement as HTMLElement | null)?.blur?.(); stopSpeaking(); this.listen?.stop(); if (this.typing) clearInterval(this.typing); padNav.setActive(null); this.onClose(); }
  private whyUI(r: Reply) { const w = $('.why', this.el); const d = r.trust_delta; w.innerHTML = `<b class="${d > 0 ? 'up' : d < 0 ? 'down' : 'flat'}">Trust ${d > 0 ? '+' : ''}${d}</b> ${(r.reason ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}`; w.classList.add('show'); }
  private trustUI() { $('.trust', this.el).innerHTML = `trust ${this.mind!.trust}<span class="meter"><i style="width:${this.mind!.trust}%"></i></span>`; }
  private chips(list: string[]) {
    const box = $('.chips', this.el); box.innerHTML = '';
    for (const c of list) { const b = document.createElement('button'); b.className = 'btn chip'; b.dataset.nav = '1'; b.textContent = c; b.onclick = () => this.send(c); box.appendChild(b); }
    padNav.mark();
  }
  private skip() { if (this.typing) { clearInterval(this.typing); this.typing = null; $('.text', this.el).textContent = this.full; } }
  private say(text: string, emo: Emotion) {
    const m = this.mind!; this.full = text; const t = $('.text', this.el); t.textContent = ''; t.classList.remove('think');
    const face = $<HTMLCanvasElement>('canvas', this.el); drawFace(face, m.card.color, emo, true);
    speak(text, { pitch: m.card.voice.pitch, rate: m.card.voice.rate, pick: new RegExp(m.card.voice.pick, 'i') });
    let i = 0; if (this.typing) clearInterval(this.typing);
    this.typing = window.setInterval(() => { i += 1; t.textContent = text.slice(0, i); if (i % 2 === 0 && text[i - 1] !== ' ') sfx.blip(m.card.blip); if (i >= text.length) { clearInterval(this.typing!); this.typing = null; drawFace(face, m.card.color, emo, false); } }, 26);
  }
  async send(raw: string) {
    const text = raw.trim(); if (!text || this.busy || !this.mind) return; this.busy = true; stopSpeaking(); this.skip();
    $('.text', this.el).innerHTML = `<span class="hint">${text.replace(/[<>&]/g, '')}</span><br><span class="think">${this.mind.card.name} listens</span>`;
    drawFace($<HTMLCanvasElement>('canvas', this.el), this.mind.card.color, 'cynical'); sfx.select();
    const r = await this.mind.ask(text, this.getTele()); this.busy = false; if (!this.open_) return;
    this.say(r.dialogue, r.emotion); this.trustUI(); this.whyUI(r); inspector.set(this.mind, r, this.getTele()); this.opts.onReply?.(r, text);
  }
  private async mic() {
    if (this.listen) { this.listen.stop(); return; }
    const btn = $('[data-mic]', this.el); btn.textContent = '🎤 Listening…'; const inp = $<HTMLInputElement>('input', this.el);
    const l = listenOnce((t) => { inp.value = t; }); this.listen = l; const text = await l.done; this.listen = null; btn.textContent = '🎤 Voice';
    if (text.trim()) { inp.value = ''; this.send(text); } else inp.placeholder = "Didn't catch that. Try again or type.";
  }
}
export const dialogue = new Dialogue();

// ---------------------------------------------------------------- prologue cinematic (typed lines over rising lanterns)
export class Cinematic {
  el!: HTMLElement; private timers: number[] = []; private done: (() => void) | null = null;
  init() {
    this.el = document.createElement('div'); this.el.id = 'cine'; this.el.className = 'overlay'; root().appendChild(this.el);
    this.el.innerHTML = `<div class="who"></div><div class="line"></div><div class="skip">PRESS ANY KEY TO SKIP</div>`;
    for (let i = 0; i < 26; i++) { const l = document.createElement('div'); l.className = 'lant'; l.style.left = `${Math.random() * 100}%`; l.style.animationDuration = `${9 + Math.random() * 9}s`; l.style.animationDelay = `${-Math.random() * 14}s`; this.el.prepend(l); }
    for (let i = 0; i < 40; i++) { const l = document.createElement('div'); l.className = 'rain'; l.style.left = `${Math.random() * 100}%`; l.style.animationDuration = `${2.5 + Math.random() * 3}s`; l.style.animationDelay = `${-Math.random() * 5}s`; this.el.prepend(l); }
    const skip = () => { if (this.el.classList.contains('show')) this.finish(); };
    window.addEventListener('keydown', skip); this.el.addEventListener('click', skip); setInterval(() => { const gp = (navigator.getGamepads?.() ?? []).find(Boolean); if (gp && gp.buttons[0]?.pressed) skip(); }, 120);
  }
  play(onDone: () => void) {
    this.done = onDone; this.el.classList.add('show'); audioCtx(); padNav.setActive(null);
    const L: [string, string, number][] = story.prologue.map((p) => [p.who, p.line, p.ms]); const bells = story.prologue.map((p) => !!(p as any).bell);
    let at = 0; L.forEach(([who, line, dur], i) => { this.timers.push(window.setTimeout(() => this.show(who, line, bells[i]), at)); at += dur; }); this.timers.push(window.setTimeout(() => this.finish(), at));
  }
  private show(who: string, line: string, bell: boolean) {
    $('.who', this.el).textContent = who; const ln = $('.line', this.el); ln.textContent = ''; if (bell) sfx.chime(1.3); let i = 0; const iv = window.setInterval(() => { i += 2; ln.textContent = line.slice(0, i); if (i >= line.length) clearInterval(iv); }, 28); this.timers.push(iv);
  }
  finish() { this.timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); this.timers = []; this.el.classList.remove('show'); const d = this.done; this.done = null; d?.(); }
}

// ---------------------------------------------------------------- menus
export class Menus {
  journeyEl!: HTMLElement; echoEl!: HTMLElement; journal!: HTMLElement; staticEl!: HTMLElement; menu!: HTMLElement; set!: HTMLElement; pause!: HTMLElement; ctl!: HTMLElement; end!: HTMLElement; tip!: HTMLElement; toastEl!: HTMLElement; hud!: HTMLElement; zoneEl!: HTMLElement; fade!: HTMLElement; pressure!: HTMLElement;
  stack: HTMLElement[] = []; cine = new Cinematic();
  constructor(private h: Hooks) {}
  private mk(cls: string, html: string) { const d = document.createElement('div'); d.className = 'overlay ' + cls; d.innerHTML = `<div class="panel">${html}</div>`; root().appendChild(d); return d; }

  init() {
    this.pressure = document.createElement('div'); this.pressure.id = 'pressure'; root().appendChild(this.pressure);
    this.hud = document.createElement('div'); this.hud.id = 'hud'; this.hud.innerHTML = `<div class="lbl">LIFE</div><div class="bar"><div class="fill"></div></div><div class="lbl s">STAMINA</div><div class="bar st"><div class="fill"></div></div>`; root().appendChild(this.hud);
    this.zoneEl = document.createElement('div'); this.zoneEl.id = 'zone'; root().appendChild(this.zoneEl);
    this.journeyEl = document.createElement('div'); this.journeyEl.id = 'journey'; this.journeyEl.innerHTML = '<div class="track"><div class="fill"></div></div><div class="pips"></div><div class="cnt"></div>'; root().appendChild(this.journeyEl);
    this.echoEl = document.createElement('div'); this.echoEl.id = 'echo'; root().appendChild(this.echoEl);
    this.journal = this.mk('journal', '<h2>Echoes &amp; memories</h2><div class="jcols"><div class="jl"></div><div class="jr"></div></div><div class="col" style="margin-top:12px"><button class="btn" data-nav data-back>Back</button></div>'); this.journal.querySelector('[data-back]')!.addEventListener('click', () => this.back());
    this.staticEl = document.createElement('div'); this.staticEl.id = 'static'; this.staticEl.innerHTML = `<div class="lbl">THE UNMAKING</div><div class="bar"><div class="fill"></div></div>`; root().appendChild(this.staticEl);
    this.menu = this.mk('', `<h1>${story.title.name}<small>${story.title.tag}</small></h1><p class="sub">${story.title.blurb}</p>
      <div class="col"><button class="btn" data-nav id="m-play">Begin</button><button class="btn" data-nav id="m-set">Settings</button><button class="btn" data-nav id="m-ctl">How to play</button><button class="btn" data-nav id="m-reset">Forget every conversation</button></div>
      <p class="hint" id="m-brain" style="margin-top:18px;text-align:center"></p><p class="hint" style="text-align:center">Best in Chrome / Edge · keyboard & mouse or controller · F2 opens the NPC Brain Inspector</p><p class="hint" style="text-align:center;opacity:.55;font-size:13px;letter-spacing:.3em">BUILD ${__BUILD__}</p>`);
    this.pause = this.mk('', `<h1 style="font-size:44px">PAUSED</h1><div class="col"><button class="btn" data-nav id="p-res">Resume</button><button class="btn" data-nav id="p-jr">Echoes &amp; memories</button><button class="btn" data-nav id="p-set">Settings</button><button class="btn" data-nav id="p-ctl">How to play</button><button class="btn" data-nav id="p-rst">Restart run</button><button class="btn" data-nav id="p-quit">Title</button></div>`);
    this.ctl = this.mk('howto', this.howtoHTML());
    this.end = this.mk('', `<h1 id="end-title" style="font-size:46px"></h1><p class="sub serif" id="end-text" style="max-width:720px;font-size:25px;line-height:1.4"></p><p class="hint" id="end-stats" style="text-align:center"></p><div class="col"><button class="btn" data-nav id="e-again">Walk again</button><button class="btn" data-nav id="e-title">Title</button></div>`);
    this.buildSettings();
    this.tip = document.createElement('div'); this.tip.id = 'hud-tip'; root().appendChild(this.tip);
    this.toastEl = document.createElement('div'); this.toastEl.id = 'toast'; root().appendChild(this.toastEl);
    this.fade = document.createElement('div'); this.fade.id = 'fade'; root().appendChild(this.fade);
    $('#m-play').onclick = () => { audioCtx(); sfx.confirm(); this.closeAll(); this.h.onPlay(); };
    $('#m-set').onclick = () => this.open(this.set); $('#m-ctl').onclick = () => this.open(this.ctl);
    $('#m-reset').onclick = () => { resetRun(); this.toast('Memories erased'); };
    $('#p-res').onclick = () => { this.closeAll(); this.h.onResume(); }; $('#p-set').onclick = () => this.open(this.set); $('#p-jr').onclick = () => this.h.openJournal?.(); $('#p-ctl').onclick = () => this.open(this.ctl);
    $('#p-rst').onclick = () => { this.closeAll(); this.h.onRestart(); }; $('#p-quit').onclick = () => { this.closeAll(); this.h.onQuit(); this.showTitle(); };
    $('#e-again').onclick = () => { this.closeAll(); this.h.onRestart(); }; $('#e-title').onclick = () => { this.closeAll(); this.h.onQuit(); this.showTitle(); };
    this.ctl.querySelector('[data-back]')!.addEventListener('click', () => this.back());
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.stack.length && !dialogue.active) { e.preventDefault(); e.stopImmediatePropagation(); this.back(); } }, true);
    inspector.init(); dialogue.init(); this.cine.init();
    fetch('/api/status').then((r) => r.json()).then((j) => { $('#m-brain').textContent = j.keyPresent ? `NPC brain: free cloud models (${j.models[0] ?? '?'}) with offline fallback` : 'NPC brain: offline (add OPENROUTER_API_KEY to .env for cloud AI)'; }).catch(() => { $('#m-brain').textContent = 'NPC brain: offline fallback'; });
  }

  private howtoHTML(): string {
    const k = (t: string, cls = '') => `<span class="key ${cls}">${t}</span>`;
    return `<h2>How to play</h2>
      <div class="rules">
        <div><b>FORWARD ONLY</b>The Unmaking eats everything behind you. Stand still and it speeds up.</div>
        <div><b>LIFE</b>A thin bar appears when you are hurt. Lanterns heal you and save your place. You can never run out of tries.</div>
        <div><b>STAMINA</b>Sprint, attacks and dash share one pool. Rest and it refills; run it dry and you are winded for a moment.</div>
        <div><b>SPEAK TO EVERYONE</b>They are minds, not scripts. They remember what you say, and your words change the world.</div>
      </div>
      <div class="cols">
        <div class="kb"><h3>Keyboard &amp; mouse</h3>
          <div class="kgrid">
            <div class="kc c1 r1">${k('W')}<i>jump</i></div><div class="kc c0 r2">${k('A')}<i>left</i></div><div class="kc c1 r2">${k('S')}<i>crouch</i></div><div class="kc c2 r2">${k('D')}<i>right</i></div>
            <div class="kc c4 r1">${k('E')}<i>speak · use · hold</i></div><div class="kc c5 r1">${k('J')}<i>light attack</i></div><div class="kc c6 r1">${k('L')}<i>heavy attack</i></div>
            <div class="kc c0 r3 span3">${k('Space', 'xl')}<i>jump (hold = higher)</i></div><div class="kc c4 r2 span2">${k('Shift', 'wide')}<i>dash · invulnerable</i></div><div class="kc c6 r2">${k('Ctrl')}<i>sprint</i></div>
            <div class="kc c4 r3">${k('Esc')}<i>pause</i></div><div class="kc c5 r3">${k('F2')}<i>NPC brain</i></div><div class="kc c6 r3">${k('H')}<i>this guide</i></div>
          </div></div>
        <div class="pad"><h3>Controller</h3>
          <svg viewBox="0 0 440 290" width="100%"><g fill="none" stroke="#bdbdbd" stroke-width="1.6">
            <path d="M120 60 Q80 60 60 120 Q40 190 70 215 Q100 235 130 195 L165 160 L275 160 L310 195 Q340 235 370 215 Q400 190 380 120 Q360 60 320 60 Z"/>
            <circle cx="140" cy="112" r="22"/><circle cx="140" cy="112" r="9" fill="#e9e9e9"/><circle cx="268" cy="165" r="18"/>
            <circle cx="330" cy="112" r="11"/><circle cx="352" cy="90" r="11"/><circle cx="308" cy="90" r="11"/><circle cx="330" cy="68" r="11"/>
            <path d="M98 150 h24 M110 138 v24"/></g>
          <g fill="#fff" font-family="Jost" font-size="12" letter-spacing="1">
            <text x="330" y="116" text-anchor="middle" font-size="11">A</text><text x="352" y="94" text-anchor="middle" font-size="11">B</text><text x="308" y="94" text-anchor="middle" font-size="11">X</text><text x="330" y="72" text-anchor="middle" font-size="11">Y</text></g>
          <g fill="#bdbdbd" font-family="Jost" font-size="12.5" letter-spacing="1" text-anchor="middle">
            <text x="140" y="40">LEFT STICK · move · crouch</text>
            <text x="220" y="258">A jump · B dash · X blade · Y speak or hold</text>
            <text x="220" y="278">LT also dashes · Start pause · Back brain</text></g></svg>
          <p class="hint" style="margin:6px 0 0">In conversation: D-pad + A to choose a thought · X to speak · B to leave</p></div>
      </div>
      <div class="col" style="margin-top:12px"><button class="btn" data-nav data-back id="howto-btn">Back</button></div>`;
  }
  /** First-run guide shown once after the prologue. */
  showHowTo(onGo: () => void) {
    const btn = this.ctl.querySelector<HTMLButtonElement>('#howto-btn')!; btn.textContent = 'Walk forward';
    this.howtoCb = () => { btn.textContent = 'Back'; onGo(); };
    this.stack = [this.ctl]; this.show(this.ctl);
  }
  setStatic(gap: number, show: boolean) { const f = Math.max(0, Math.min(1, 1 - gap / 40)); this.staticEl.style.opacity = show && gap < 40 ? String(0.25 + f * 0.75) : '0'; ($('.fill', this.staticEl) as HTMLElement).style.width = `${f * 100}%`; this.staticEl.classList.toggle('danger', gap < 12); }

  private buildSettings() {
    const rng = (k: string, label: string) => `<div class="row"><label>${label}</label><input data-nav type="range" min="0" max="1" step="0.05" data-k="${k}"></div>`;
    this.set = this.mk('', `<h2>Display</h2>
      <div class="row"><label>Window size</label><select data-nav data-k="windowRes"><option value="auto">Auto (fill window)</option><option>1280x720</option><option>1600x900</option><option>1920x1080</option><option>2560x1440</option></select></div>
      <div class="row"><label>Render quality</label><select data-nav data-k="renderScale"><option value="1">100% (sharpest)</option><option value="0.75">75%</option><option value="0.5">50% (fastest)</option></select></div>
      <div class="row"><label>Battery saver (30 fps, lighter look)</label><input data-nav type="checkbox" data-k="saver"></div>
      <div class="row"><label>Fullscreen</label><button class="btn" data-nav id="s-fs">Toggle (F11)</button></div>
      ${rng('grain', 'Film grain')}<div class="row"><label>Light bloom &amp; beams</label><input data-nav type="checkbox" data-k="bloom"></div>
      <div class="row"><label>Advanced light &amp; glitch FX</label><input data-nav type="checkbox" data-k="post"></div>
      <div class="row"><label>Character style</label><select data-nav data-k="skin" id="s-skin"><option value="procedural">Silhouette (built-in)</option></select></div>
      <div class="row"><label>Red accent (story doc)</label><input data-nav type="checkbox" data-k="accent"></div>
      <h2>Audio &amp; voice</h2>${rng('master', 'Master')}${rng('sfx', 'Effects')}${rng('voice', 'NPC voice')}
      <div class="row"><label>NPC speech (TTS)</label><input data-nav type="checkbox" data-k="ttsOn"></div>
      <div class="row"><label>Output device</label><select data-nav id="s-out"><option value="default">System default</option></select></div>
      <div class="row"><label>Input device (mic)</label><select data-nav id="s-in"><option value="default">System default</option></select></div>
      <div class="row"><label></label><button class="btn" data-nav id="s-unlock">Show device names</button><button class="btn" data-nav id="s-test">Test</button></div><p class="hint" id="s-note"></p>
      <h2>Gameplay &amp; AI</h2>${rng('shake', 'Screen shake')}
      <div class="row"><label>Movement smoothing</label><input data-nav type="range" min="0" max="1" step="0.05" data-k="moveSmooth"></div>
      <div class="row"><label>Stick dead zone</label><input data-nav type="range" min="0" max="0.6" step="0.02" data-k="stickDeadzone"></div>
      <div class="row"><label>Dead zone type</label><select data-nav data-k="deadzoneType"><option value="radial">Radial (recommended)</option><option value="axial">Axial</option><option value="off">Off</option></select></div>
      <div class="row"><label>Adaptive help after deaths</label><input data-nav type="checkbox" data-k="assist"></div>
      <div class="row"><label>NPC brain</label><select data-nav data-k="brain"><option value="auto">Auto (cloud → offline)</option><option value="cloud">Cloud only</option><option value="offline">Offline</option></select></div>
      <div class="col" style="margin-top:14px"><button class="btn" data-nav data-back>Back</button></div>`);
    const apply = (el: HTMLInputElement | HTMLSelectElement) => {
      const k = el.dataset.k; if (!k) return; const v = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el instanceof HTMLInputElement && el.type === 'range' ? Number(el.value) : k === 'renderScale' ? Number(el.value) : el.value;
      if (k === 'saver') { const prev = JSON.parse(localStorage.getItem('wox.saverPrev') || 'null'); if (v === settings.saver) { /* input and change both fire: apply once */ } else if (v) { localStorage.setItem('wox.saverPrev', JSON.stringify({ post: settings.post, bloom: settings.bloom, renderScale: settings.renderScale, grain: settings.grain })); Object.assign(settings, { post: false, bloom: false, renderScale: 0.75, grain: 0.2 }); } else if (prev) { Object.assign(settings, prev); localStorage.removeItem('wox.saverPrev'); } settings.saver = !!v; this.syncSettings(); }
      (settings as any)[k] = v; saveSettings(); applyVolume(); document.body.classList.toggle('accent', settings.accent); this.h.applyDisplay();
    };
    this.set.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k]').forEach((el) => { el.addEventListener('input', () => apply(el)); el.addEventListener('change', () => apply(el)); });
    $('#s-fs').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };
    $('#s-test').onclick = () => { audioCtx(); sfx.chime(1); speak('Forward only.', { pitch: 0.8, rate: 0.9, pick: /./ }); };
    $('#s-unlock').onclick = async () => { const ok = await unlockDeviceLabels(); this.deviceList(); $('#s-note').textContent = ok ? 'Device names unlocked.' : 'Mic permission denied; names stay hidden.'; };
    $<HTMLSelectElement>('#s-out').onchange = async (e) => { settings.speakerId = (e.target as HTMLSelectElement).value; saveSettings(); audioCtx(); const ok = await applySink(); $('#s-note').textContent = ok ? 'Game audio now plays on that device.' : 'Output routing needs Chrome/Edge. Using the default device.'; sfx.pickup(); };
    $<HTMLSelectElement>('#s-in').onchange = (e) => { settings.micId = (e.target as HTMLSelectElement).value; saveSettings(); $('#s-note').textContent = 'Speech recognition uses the mic that is default in your OS/browser.'; };
    this.set.querySelector('[data-back]')!.addEventListener('click', () => this.back()); this.syncSettings();
  }
  private async deviceList() {
    const d = await listDevices();
    const fill = (id: string, list: MediaDeviceInfo[], cur: string) => { const s = $<HTMLSelectElement>(id); s.innerHTML = '<option value="default">System default</option>' + list.filter((x) => x.deviceId !== 'default').map((x, i) => `<option value="${x.deviceId}">${x.label || 'Device ' + (i + 1)}</option>`).join(''); s.value = [...s.options].some((o) => o.value === cur) ? cur : 'default'; };
    fill('#s-out', d.outputs, settings.speakerId); fill('#s-in', d.inputs, settings.micId);
    $('#s-note').textContent = (d.labelsHidden ? 'Click “Show device names” to see device names. ' : '') + (ttsSupported() ? '' : 'Speech output unsupported here. ') + (sttSupported() ? '' : 'Voice input needs Chrome/Edge.');
  }
  setSkins(list: { id: string; name: string; mode: string }[]) { const sel = $<HTMLSelectElement>('#s-skin'); sel.innerHTML = '<option value="procedural">Silhouette (built-in)</option>' + list.map((k) => `<option value="${k.id}">${k.name} (${k.mode})</option>`).join(''); sel.value = settings.skin; }
  syncSettings() { this.set.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k]').forEach((el) => { const v = (settings as any)[el.dataset.k!]; if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = !!v; else el.value = String(v); }); document.body.classList.toggle('accent', settings.accent); void this.deviceList(); }

  private show(el: HTMLElement) { [this.menu, this.pause, this.set, this.ctl, this.end, this.journal].forEach((e) => e.classList.remove('show')); el.classList.add('show'); padNav.setActive(el); padNav.onX = null; padNav.onBack = () => this.back(); }
  open(el: HTMLElement) { if (el === this.set) this.syncSettings(); this.stack.push(el); this.show(el); sfx.confirm(); }
  howtoCb: (() => void) | null = null;
  back() { if (this.howtoCb) { const cb = this.howtoCb; this.howtoCb = null; this.closeAll(); cb(); return; } if (this.stack.length > 1) { this.stack.pop(); this.show(this.stack[this.stack.length - 1]); } else if (this.stack[0] === this.pause || this.stack[0] === this.ctl || this.stack[0] === this.journal) { this.closeAll(); this.h.onResume(); } }
  closeAll() { this.stack = []; [this.menu, this.pause, this.set, this.ctl, this.end, this.journal].forEach((e) => e.classList.remove('show')); padNav.setActive(null); }
  showTitle() { this.stack = [this.menu]; this.show(this.menu); }
  showPause() { this.stack = [this.pause]; this.show(this.pause); }
  showEnd(title: string, text: string, stats: string) { $('#end-title').textContent = title; $('#end-text').textContent = text; $('#end-stats').textContent = stats; this.stack = [this.end]; this.show(this.end); }
  get blocking() { return this.stack.length > 0 || dialogue.active || this.cine.el.classList.contains('show'); }
  tipText(t: string | null) { this.tip.style.display = t ? 'block' : 'none'; if (t) this.tip.textContent = t; }
  zoneCard(name: string, objective: string) { this.zoneEl.innerHTML = `${name}<small>${objective}</small>`; this.zoneEl.classList.remove('show'); void this.zoneEl.offsetWidth; this.zoneEl.classList.add('show'); }
  setHealth(frac: number, show: boolean, stam = 1, exhausted = false) {
    const showSt = stam < 0.999 || exhausted; this.hud.classList.toggle('show', show || showSt); this.hud.classList.toggle('low', frac < 0.3); this.hud.classList.toggle('exh', exhausted);
    ($('.bar:not(.st) .fill', this.hud) as HTMLElement).style.width = `${Math.max(0, frac) * 100}%`; ($('.bar.st .fill', this.hud) as HTMLElement).style.width = `${Math.max(0, stam) * 100}%`;
  }
  flashStamina() { this.hud.classList.add('show', 'deny'); window.setTimeout(() => this.hud.classList.remove('deny'), 380); }
  setPressure(v: number) { this.pressure.style.opacity = String(Math.max(0, Math.min(1, v))); }
  blackout(on: boolean, text = '') { this.fade.innerHTML = text ? `<div class="fw">${text.replace(/\n/g, '<br>')}</div>` : ''; this.fade.style.opacity = on ? '1' : '0'; }
  setJourney(frac: number, lit: boolean[], echoes: string) { ($('.fill', this.journeyEl) as HTMLElement).style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`; const pips = $('.pips', this.journeyEl); if (pips.children.length !== lit.length) pips.innerHTML = lit.map(() => '<i></i>').join(''); lit.forEach((l, i) => (pips.children[i] as HTMLElement).classList.toggle('on', l)); $('.cnt', this.journeyEl).textContent = echoes; this.journeyEl.classList.toggle('show', true); }
  echoCaption(title: string, text: string) { this.echoEl.innerHTML = `<b>ECHO · ${title}</b>${text}`; this.echoEl.classList.remove('show'); void this.echoEl.offsetWidth; this.echoEl.classList.add('show'); }
  showJournal(echoes: { title: string; text: string; got: boolean }[], npcs: { name: string; trust: number; color: string }[], memory: string[], codex: string) {
    $('.jl', this.journal).innerHTML = `<h3>ECHOES ${echoes.filter((e) => e.got).length}/${echoes.length}</h3>` + echoes.map((e) => e.got ? `<div class="eg"><b>${e.title}</b>${e.text}</div>` : '<div class="eg lock"><b>• • •</b>Not yet found.</div>').join('');
    $('.jr', this.journal).innerHTML = '<h3>WHAT THEY REMEMBER</h3>' + npcs.map((n) => `<div class="tr"><span>${n.name}</span><span class="meter"><i style="width:${n.trust}%"></i></span><span>${n.trust}</span></div>`).join('') + `<div class="mem">${memory.length ? memory.map((m) => `<p>${m.replace(/[<>&]/g, '')}</p>`).join('') : '<p class="hint">Nothing yet. Speak to someone.</p>'}</div><p class="hint">${codex}</p>`;
    this.echoEl.classList.remove('show'); this.stack = [this.journal]; this.show(this.journal);
  }
  private toastT = 0;
  toast(t: string) { this.toastEl.textContent = t; this.toastEl.style.display = 'block'; clearTimeout(this.toastT); this.toastT = window.setTimeout(() => (this.toastEl.style.display = 'none'), 2800); }
}
