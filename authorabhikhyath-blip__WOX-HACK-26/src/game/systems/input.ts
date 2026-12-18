// Unified action layer: keyboard + mouse + gamepad -> one set of actions.
// Game code never reads raw keys; this is also where rebinding would live.
import { settings } from '../settings';
export type Device = 'kb' | 'pad';
export interface Actions {
  x: number;                 // -1..1 horizontal move
  down: boolean; up: boolean;
  hop: boolean;              // jump key edge from Space/Z/A only (used to let go of ropes)
  interactHeld: boolean; grabHeld: boolean; throwPressed: boolean; aimStick: { x: number; y: number } | null;
  jumpHeld: boolean; jumpPressed: boolean; jumpReleased: boolean;
  sprintHeld?: boolean; heavyPressed?: boolean;
  attackPressed: boolean; interactPressed: boolean; commandPressed: boolean;
  pausePressed: boolean; inspectorPressed: boolean; helpPressed: boolean; journalPressed: boolean;
  aim: { x: number; y: number } | null; // mouse position in canvas pixels (null on pad)
}

const KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], down: ['KeyS', 'ArrowDown'],
  up: ['KeyW', 'ArrowUp'], hop: ['Space', 'KeyZ'], grab: ['ShiftLeft', 'ShiftRight', 'KeyF'], throw: ['KeyK', 'KeyT'],
  attack: ['KeyJ', 'KeyX'], heavy: ['KeyL', 'KeyC'], sprint: ['ControlLeft', 'ControlRight', 'KeyV'], interact: ['KeyE', 'Enter'], command: ['KeyQ'], pause: ['Escape', 'KeyP'], inspector: ['F2', 'Backquote'], help: ['KeyH'], journal: ['Tab'],
};
// Standard gamepad mapping: 0=A 1=B 2=X 3=Y 4=LB 5=RB 9=Start 8=Back
const DEADZONE = 0.22;

function typing(): boolean {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
}

export class Controls {
  device: Device = 'kb';
  padKind: 'xbox' | 'ps' | 'generic' = 'generic';
  private down = new Set<string>();
  private pressed = new Set<string>();
  private prevPad: boolean[] = [];
  private smx = 0; private prevJump = false; private prevHop = false;
  private mouse = { x: 0, y: 0, active: false, click: false, rclick: false };
  private clientToGame: (cx: number, cy: number) => { x: number; y: number };
  enabled = true;

  constructor(canvasProvider: () => HTMLCanvasElement, toGame: (cx: number, cy: number) => { x: number; y: number }) {
    this.clientToGame = toGame;
    window.addEventListener('keydown', (e) => {
      if (typing() && e.code !== 'F2') return;
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code); this.device = 'kb';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    const bind = () => {
      const c = canvasProvider();
      c.addEventListener('mousemove', (e) => { const p = this.clientToGame(e.clientX, e.clientY); this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.active = true; this.device = 'kb'; });
      c.addEventListener('mousedown', (e) => { const p = this.clientToGame(e.clientX, e.clientY); this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.active = true; this.device = 'kb'; if (e.button === 0) this.mouse.click = true; if (e.button === 2) this.mouse.rclick = true; });
      c.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bind();
    window.addEventListener('gamepadconnected', (e) => {
      const id = (e as GamepadEvent).gamepad.id.toLowerCase();
      this.padKind = /054c|playstation|dualsense|dualshock/.test(id) ? 'ps' : /xbox|045e|xinput/.test(id) ? 'xbox' : 'generic';
    });
  }

  private any(codes: string[], set: Set<string>) { return codes.some((c) => set.has(c)); }

  /** Poll once per rendered frame. Returns edge-triggered presses for that frame. */
  poll(): Actions {
    const kd = (k: string[]) => this.any(k, this.down);
    const kp = (k: string[]) => this.any(k, this.pressed);
    let x = (kd(KEYS.right) ? 1 : 0) - (kd(KEYS.left) ? 1 : 0);
    let down = kd(KEYS.down);
    let hopHeld = kd(KEYS.hop); let up = kd(KEYS.up);
    let jumpHeld = hopHeld || up;
    let grab = kd(KEYS.grab); let thr = kp(KEYS.throw); let aimStick: { x: number; y: number } | null = null;
    let attack = kp(KEYS.attack) || this.mouse.click; let heavy = kp(KEYS.heavy) || this.mouse.rclick; let sprint = kd(KEYS.sprint);
    let interact = kp(KEYS.interact); let interactHeld = kd(KEYS.interact);
    let command = kp(KEYS.command);
    let pause = kp(KEYS.pause);
    let insp = kp(KEYS.inspector); const help = kp(KEYS.help); const journal = kp(KEYS.journal);

    const pads = (navigator.getGamepads?.() ?? []).filter(Boolean) as Gamepad[];
    const gp = pads[0];
    if (gp) {
      const b = gp.buttons.map((v) => v.pressed);
      const edge = (i: number) => b[i] && !this.prevPad[i];
      let ax = gp.axes[0] ?? 0; const ay0 = gp.axes[1] ?? 0; const dz = Math.min(0.6, Math.max(0, settings.stickDeadzone ?? DEADZONE));
      if (settings.deadzoneType === 'radial') { const m = Math.hypot(ax, ay0); ax = m < dz ? 0 : ax * ((m - dz) / (1 - dz)) / m; }      // radial: circular dead area, smooth ramp from the edge
      else if (settings.deadzoneType === 'axial') { ax = Math.abs(ax) < dz ? 0 : Math.sign(ax) * ((Math.abs(ax) - dz) / (1 - dz)); }   // axial: each axis on its own
      else if (Math.abs(ax) < 0.05) ax = 0;
      const dx = (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
      const padX = dx !== 0 ? dx : ax;
      const padJump = b[0]; hopHeld = hopHeld || padJump; up = up || b[12] || (gp.axes[1] ?? 0) < -0.6;
      const padDown = b[13] || (gp.axes[1] ?? 0) > 0.6;
      grab = grab || b[1] || (gp.buttons[6]?.value ?? 0) > 0.4; heavy = heavy || edge(5); sprint = sprint || (gp.buttons[7]?.value ?? 0) > 0.5 || b[10];
      const rx = gp.axes[2] ?? 0, ry = gp.axes[3] ?? 0; if (Math.hypot(rx, ry) > 0.35) aimStick = { x: rx, y: ry };
      if (padX !== 0 || padJump || b.some((v, i) => v && !this.prevPad[i])) this.device = 'pad';
      if (padX !== 0) x = padX;
      down = down || padDown; jumpHeld = jumpHeld || padJump;
      attack = attack || edge(2); interact = interact || edge(3); interactHeld = interactHeld || b[3];
      command = command || edge(4); pause = pause || edge(9); insp = insp || edge(8);
      this.prevPad = b;
    }
    { const k = 1 - 0.8 * Math.min(1, Math.max(0, settings.moveSmooth ?? 0)); this.smx += (x - this.smx) * k; if (x === 0 && Math.abs(this.smx) < 0.08) this.smx = 0; if (Math.abs(x - this.smx) < 0.02) this.smx = x; x = this.smx; }   // short input ramp: no frame-to-frame twitch
    const a: Actions = {
      x, down, up, jumpHeld, hop: hopHeld && !this.prevHop, interactHeld, grabHeld: grab, throwPressed: thr, aimStick,
      jumpPressed: jumpHeld && !this.prevJump, jumpReleased: !jumpHeld && this.prevJump,
      sprintHeld: sprint, heavyPressed: heavy, attackPressed: attack, interactPressed: interact, commandPressed: command,
      pausePressed: pause, inspectorPressed: insp, helpPressed: help, journalPressed: journal,
      aim: this.mouse.active && this.device === 'kb' ? { x: this.mouse.x, y: this.mouse.y } : null,
    };
    this.prevJump = jumpHeld; this.prevHop = hopHeld;
    this.pressed.clear(); this.mouse.click = false; this.mouse.rclick = false;
    if (!this.enabled) { a.x = 0; a.jumpHeld = false; a.jumpPressed = false; a.hop = false; a.interactHeld = false; a.grabHeld = false; a.attackPressed = false; a.heavyPressed = false; a.sprintHeld = false; a.interactPressed = false; a.commandPressed = false; a.throwPressed = false; }
    return a;
  }

  /** Button label for a prompt, matching the device the player last used. */
  glyph(action: 'interact' | 'attack' | 'heavy' | 'sprint' | 'jump' | 'command' | 'talk' | 'grab' | 'throw' | 'dash' | 'crouch'): string {
    if (this.device === 'pad') {
      const ps = this.padKind === 'ps';
      return { interact: ps ? '△' : 'Y', talk: ps ? '△' : 'Y', attack: ps ? '□' : 'X', heavy: 'RB', sprint: 'RT', jump: ps ? '✕' : 'A', command: 'LB', grab: ps ? '○' : 'B', throw: 'RB', dash: ps ? '○' : 'B', crouch: 'Stick ↓' }[action];
    }
    return { interact: 'E', talk: 'E', attack: 'J / Click', heavy: 'L / R-Click', sprint: 'Ctrl', jump: 'Space', command: 'Q', grab: 'Shift', throw: 'K / R-Click', dash: 'Shift', crouch: 'S' }[action];
  }
}
