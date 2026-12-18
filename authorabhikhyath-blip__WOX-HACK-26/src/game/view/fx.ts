import type { Graphics } from 'pixi.js';

/** Critically-damped-ish spring: smooths pose parameters so state changes never "pop" (Animation Bootcamp approach). */
export class Spring {
  x: number; v = 0; constructor(x = 0, public k = 140, public d = 17) { this.x = x; }
  step(target: number, dt: number) { const dt2 = Math.min(dt, 1 / 30); this.v += ((target - this.x) * this.k - this.v * this.d) * dt2; this.x += this.v * dt2; return this.x; }
  kick(impulse: number) { this.v += impulse; }
}

type Kind = 'dust' | 'spark' | 'ash' | 'ring' | 'streak';
interface P { k: Kind; x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; a: number; g: number }
const CAP = 260;

/** Particle budget with a distinct signature per event type: soft puffs (dust), hard lines (sparks), slow grey flecks (ash), expanding rings (light), speed lines (dash). */
export class Fx {
  ps: P[] = [];
  private add(p: P) { if (this.ps.length >= CAP) this.ps.shift(); this.ps.push(p); }
  dust(x: number, y: number, n: number, dir = 0, power = 1) { for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + (Math.random() - 0.5) * 0.35, y: y - 0.03, vx: (Math.random() - 0.5) * 1.6 * power + dir * (0.7 + Math.random()) * power, vy: -(0.2 + Math.random() * 0.9) * power, life: 0, max: 0.35 + Math.random() * 0.35, size: 0.05 + Math.random() * 0.07, a: 0.5, g: 0.6 }); }
  sparks(x: number, y: number, dir: number, n = 9) { for (let i = 0; i < n; i++) { const a = (Math.random() - 0.5) * 2.4 + (dir > 0 ? 0 : Math.PI); const s = 3 + Math.random() * 5; this.add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, life: 0, max: 0.22 + Math.random() * 0.2, size: 0.18 + Math.random() * 0.22, a: 1, g: 9 }); } }
  ash(x: number, y: number, n: number) { for (let i = 0; i < n; i++) this.add({ k: 'ash', x: x + (Math.random() - 0.5) * 0.5, y: y - Math.random() * 1.1, vx: (Math.random() - 0.5) * 2.2, vy: -(0.3 + Math.random() * 1.6), life: 0, max: 0.9 + Math.random() * 0.9, size: 0.03 + Math.random() * 0.045, a: 0.9, g: -0.2 }); }
  ring(x: number, y: number, size = 1.4) { this.add({ k: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.7, size, a: 0.8, g: 0 }); }
  streak(x: number, y: number, dir: number) { for (let i = 0; i < 5; i++) this.add({ k: 'streak', x: x - dir * (0.1 + i * 0.12), y: y - 0.2 - Math.random() * 1.0, vx: -dir * 2, vy: 0, life: 0, max: 0.22, size: 0.7 + Math.random() * 0.8, a: 0.7, g: 0 }); }
  update(dt: number) { for (const p of this.ps) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= p.k === 'dust' ? 0.93 : 0.99; } this.ps = this.ps.filter((p) => p.life < p.max); }
  draw(g: Graphics) {
    for (const p of this.ps) {
      const t = p.life / p.max; const al = p.a * (1 - t) * (1 - t * 0.3);
      if (p.k === 'dust') g.circle(p.x, p.y, p.size * (1 + t * 2.2)).fill({ color: 0xffffff, alpha: al * 0.45 });
      else if (p.k === 'ash') g.circle(p.x, p.y, p.size).fill({ color: 0xbdbdbd, alpha: al });
      else if (p.k === 'spark') g.moveTo(p.x, p.y).lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03).stroke({ width: 0.035, color: 0xffffff, alpha: al });
      else if (p.k === 'ring') g.circle(p.x, p.y, p.size * (0.2 + t * 1.6)).stroke({ width: 0.04 * (1 - t) + 0.01, color: 0xffffff, alpha: al * 0.9 });
      else if (p.k === 'streak') g.moveTo(p.x, p.y).lineTo(p.x - Math.sign(p.vx) * -p.size, p.y).stroke({ width: 0.03, color: 0xffffff, alpha: al });
    }
  }
}
