// First-run onboarding: 4 short steps, skippable, device-aware, with a live practice pad and comfort presets.
// Design notes (docs/ONBOARDING.md): one idea per screen, learn-by-doing (keys light up as you press them), control over comfort before the first death.
import { settings, saveSettings } from '../settings';
import { sfx, audioCtx } from '../systems/audio';

export const ONBOARD_KEY = 'wox.onboarded.v2';
type Dev = 'kb' | 'pad';
interface Chip { id: string; label: string; kb: string; pad: string; codes: string[]; pb?: number[] }
const CHIPS: Chip[] = [
  { id: 'move', label: 'Move', kb: 'A  D', pad: 'Left stick', codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'] },
  { id: 'jump', label: 'Jump (hold = higher)', kb: 'Space', pad: 'A', codes: ['Space', 'KeyW', 'ArrowUp'], pb: [0] },
  { id: 'crouch', label: 'Crouch', kb: 'S', pad: 'Stick down', codes: ['KeyS', 'ArrowDown'] },
  { id: 'light', label: 'Light attack', kb: 'J / Click', pad: 'X', codes: ['KeyJ', 'KeyX'], pb: [2] },
  { id: 'heavy', label: 'Heavy attack', kb: 'L / Right-click', pad: 'RB', codes: ['KeyL', 'KeyC'], pb: [5] },
  { id: 'sprint', label: 'Sprint (uses stamina)', kb: 'Ctrl', pad: 'RT', codes: ['ControlLeft', 'ControlRight', 'KeyV'], pb: [7] },
  { id: 'dash', label: 'Dash (brief invulnerability)', kb: 'Shift', pad: 'B', codes: ['ShiftLeft', 'ShiftRight', 'KeyF'], pb: [1] },
  { id: 'use', label: 'Speak · use · hold', kb: 'E', pad: 'Y', codes: ['KeyE', 'Enter'], pb: [3] },
];

export function needsOnboarding() { return !localStorage.getItem(ONBOARD_KEY); }

export function startOnboarding(getDevice: () => Dev, onDone: () => void) {
  const host = document.getElementById('ui')!; const el = document.createElement('div'); el.className = 'overlay show ob'; host.appendChild(el);
  let step = 0; const tried = new Set<string>(); let raf = 0; const STEPS = 4;
  const finish = () => { localStorage.setItem(ONBOARD_KEY, '1'); cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey, true); window.removeEventListener('mousedown', onMouse, true); el.remove(); sfx.confirm(); onDone(); };
  const light = (id: string) => { if (!tried.has(id)) { tried.add(id); el.querySelector(`[data-chip="${id}"]`)?.classList.add('done'); const c = el.querySelector('.ob-count'); if (c) c.textContent = `${tried.size} / ${CHIPS.length} tried`; } };
  const flash = (id: string) => { const n = el.querySelector(`[data-chip="${id}"]`); if (n) { n.classList.add('hit'); window.setTimeout(() => n.classList.remove('hit'), 140); } light(id); };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(); return; }
    if (step === 1) { const c = CHIPS.find((q) => q.codes.includes(e.code)); if (c) { flash(c.id); e.stopImmediatePropagation(); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); return; } }
    if (e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); next(); }
  };
  const onMouse = (e: MouseEvent) => { if (step !== 1) return; const t = e.target as HTMLElement; if (t.closest('button')) return; if (e.button === 0) flash('light'); if (e.button === 2) flash('heavy'); };
  const pollPad = () => { const gp = (navigator.getGamepads?.() ?? []).filter(Boolean)[0]; if (gp && step === 1) { CHIPS.forEach((c) => { if (c.pb?.some((i) => (gp.buttons[i]?.pressed || (i === 7 && (gp.buttons[7]?.value ?? 0) > 0.5)))) flash(c.id); }); if (Math.abs(gp.axes[0] ?? 0) > 0.5) flash('move'); if ((gp.axes[1] ?? 0) > 0.6) flash('crouch'); } raf = requestAnimationFrame(pollPad); };
  const next = () => { if (step >= STEPS - 1) { finish(); return; } step++; render(); sfx.confirm(); };
  const prev = () => { if (step > 0) { step--; render(); } };

  const preset = (name: 'gentle' | 'standard' | 'intense') => {
    if (name === 'gentle') Object.assign(settings, { shake: 0.25, grain: 0.2, assist: true, post: false, bloom: true });
    if (name === 'standard') Object.assign(settings, { shake: 0.7, grain: 0.45, assist: true, post: true, bloom: true });
    if (name === 'intense') Object.assign(settings, { shake: 1, grain: 0.6, assist: false, post: true, bloom: true });
    saveSettings(); render();
  };
  const toggle = (k: 'assist' | 'post' | 'ttsOn', label: string, hint: string) => `<label class="ob-tg"><input type="checkbox" data-k="${k}" ${settings[k] ? 'checked' : ''}><span><b>${label}</b><i>${hint}</i></span></label>`;
  const slider = (k: 'master' | 'shake', label: string) => `<label class="ob-sl"><span>${label}</span><input type="range" min="0" max="1" step="0.05" value="${settings[k]}" data-s="${k}"><em>${Math.round(settings[k] * 100)}%</em></label>`;

  function body(): string {
    const dev = getDevice();
    if (step === 0) return `<h1>The Severance<small>FORWARD ONLY</small></h1>
      <p class="sub">You wake at the edge of a world being erased. Everyone you meet is a mind, not a script.</p>
      <div class="ob-cards"><div><b>RUN FORWARD</b><span>The Unmaking erases whatever you leave behind. Stand still and it hurries.</span></div>
      <div><b>TALK TO EVERYONE</b><span>Type, pick a thought, or speak. They remember, and your words move the world.</span></div>
      <div><b>FIGHT SMART</b><span>Light and heavy blows, a sprint lunge, a dash. All of it costs stamina. You can never run out of tries.</span></div></div>`;
    if (step === 1) return `<h1 style="font-size:34px">Try the controls<small>${dev === 'pad' ? 'CONTROLLER DETECTED' : 'KEYBOARD AND MOUSE'} · press each one</small></h1>
      <div class="ob-grid">${CHIPS.map((c) => `<div class="ob-chip ${tried.has(c.id) ? 'done' : ''}" data-chip="${c.id}"><kbd>${dev === 'pad' ? c.pad : c.kb}</kbd><span>${c.label}</span></div>`).join('')}</div>
      <p class="hint ob-count" style="text-align:center">${tried.size} / ${CHIPS.length} tried</p><p class="hint" style="text-align:center">Plug in a controller at any time. The prompts switch automatically.</p>`;
    if (step === 2) return `<h1 style="font-size:34px">Three bars<small>THE ONLY NUMBERS YOU NEED</small></h1>
      <div class="ob-bars"><div><label>LIFE</label><div class="bar"><i class="f life"></i></div><p>Appears when you are hurt. Lanterns heal you and save your place.</p></div>
      <div><label>STAMINA</label><div class="bar"><i class="f stam"></i></div><p>One shared pool: sprint, attacks, dash. It refills when you rest. Empty means winded for a moment.</p></div>
      <div><label>THE UNMAKING</label><div class="bar r"><i class="f wall"></i></div><p>Distance to the static behind you. Keep moving. Conversations slow it, never stop it.</p></div></div>
      <p class="hint" style="text-align:center">Numbers pop up when you hit or get hit. Press <b>F4</b> any time to see the exact hit boxes.</p>`;
    return `<h1 style="font-size:34px">Make it comfortable<small>CHANGE ANY OF THIS LATER IN SETTINGS</small></h1>
      <div class="ob-presets"><button class="btn" data-p="gentle">Gentle</button><button class="btn" data-p="standard">Standard</button><button class="btn" data-p="intense">Intense</button></div>
      <div class="ob-set">${slider('master', 'Volume')}${slider('shake', 'Screen shake')}
      ${toggle('assist', 'Adaptive help', 'After repeated deaths the static slows and you take less damage')}${toggle('post', 'Shader effects', 'God rays, glitch, shockwaves. Turn off for a calmer image or a weaker laptop')}${toggle('ttsOn', 'Spoken replies', 'Characters speak aloud (browser voices)')}</div>`;
  }
  function render() {
    el.innerHTML = `<div class="panel"><div class="ob-body">${body()}</div>
      <div class="ob-nav"><button class="link" data-skip>Skip tour</button><div class="dots">${Array.from({ length: STEPS }, (_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>
      <div class="ob-btns">${step > 0 ? '<button class="btn" data-back>Back</button>' : ''}<button class="btn pri" data-next>${step === STEPS - 1 ? 'Start' : 'Next'}</button></div></div></div>`;
    el.querySelector('[data-next]')!.addEventListener('click', next); el.querySelector('[data-back]')?.addEventListener('click', prev); el.querySelector('[data-skip]')!.addEventListener('click', finish);
    el.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => b.addEventListener('click', () => preset(b.dataset.p as 'gentle')));
    el.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => i.addEventListener('change', () => { (settings as any)[i.dataset.k!] = i.checked; saveSettings(); }));
    el.querySelectorAll<HTMLInputElement>('input[data-s]').forEach((i) => i.addEventListener('input', () => { (settings as any)[i.dataset.s!] = +i.value; (i.nextElementSibling as HTMLElement).textContent = `${Math.round(+i.value * 100)}%`; saveSettings(); }));
    (el.querySelector('[data-next]') as HTMLElement).focus();
  }
  audioCtx(); window.addEventListener('keydown', onKey, true); window.addEventListener('mousedown', onMouse, true); raf = requestAnimationFrame(pollPad); render();
}
