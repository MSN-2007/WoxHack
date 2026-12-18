import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Tabs / segmented control with a sliding indicator. */
export function Tabs<T extends string>({ value, onChange, options, id, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; id: string; className?: string }) {
  return (
    <div role="tablist" className={cn('inline-flex rounded-xl border border-line bg-surface p-1', className)}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)} className="relative min-h-[40px] rounded-lg px-3 text-sm font-semibold">
          {value === o.value && <motion.span layoutId={`tab-${id}`} className="absolute inset-0 rounded-lg bg-primary" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
          <span className={cn('relative z-10 flex items-center gap-1.5', value === o.value ? 'text-white' : 'text-muted')}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Animated switch. `big` is the volunteer "Available for rescue" toggle. */
export function Toggle({ checked, onChange, label, big, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; big?: boolean; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative flex shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-50', big ? 'h-12 w-24' : 'h-7 w-12', checked ? 'justify-end bg-low' : 'justify-start bg-slate-300')}
    >
      <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} className={cn('rounded-full bg-white shadow-soft', big ? 'h-10 w-10' : 'h-5 w-5')} />
    </button>
  );
}

/** Large toggle card with an icon — used instead of small checkboxes. */
export function ToggleCard({ selected, onClick, icon, title, hint, color = '#0F766E' }: { selected: boolean; onClick: () => void; icon: ReactNode; title: string; hint?: string; color?: string }) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      className={cn('relative flex min-h-[64px] w-full items-center gap-3 rounded-2xl border-2 bg-surface p-3.5 text-left transition-colors', selected ? 'shadow-glow' : 'border-line hover:border-primary/40')}
      style={selected ? { borderColor: color, backgroundColor: `${color}0F` } : undefined}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${color}1A`, color }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight">{title}</span>
        {hint && <span className="mt-0.5 block text-sm text-muted">{hint}</span>}
      </span>
      <motion.span initial={false} animate={{ scale: selected ? 1 : 0 }} className="grid h-6 w-6 place-items-center rounded-full text-white" style={{ backgroundColor: color }}>
        <Check className="h-4 w-4" />
      </motion.span>
    </motion.button>
  );
}

/** Tappable chip (volunteer skills, filters). */
export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      whileTap={{ scale: 0.94 }}
      className={cn('inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 px-4 text-sm font-semibold transition-colors', selected ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink hover:border-primary/50')}
    >
      {selected && <Check className="h-4 w-4" />}
      {children}
    </motion.button>
  );
}

/** Horizontal stepper with an animated progress fill. */
export function Stepper({ steps, current, id }: { steps: string[]; current: number; id: string }) {
  return (
    <ol className="flex w-full items-start" aria-label="Progress">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className="relative flex flex-1 flex-col items-center text-center" aria-current={active ? 'step' : undefined}>
            {i > 0 && (
              <span className="absolute right-1/2 top-4 h-1 w-full -translate-y-1/2 bg-line">
                <motion.span className="block h-full bg-primary" initial={false} animate={{ width: i <= current ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
              </span>
            )}
            <span className={cn('relative z-10 grid h-8 w-8 place-items-center rounded-full border-2 text-sm font-bold transition-colors', done ? 'border-primary bg-primary text-white' : active ? 'border-primary bg-surface text-primary' : 'border-line bg-surface text-muted')}>
              {active && <motion.span layoutId={`step-${id}`} className="absolute -inset-1.5 rounded-full border-2 border-primary/30" />}
              {done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <span className={cn('mt-1.5 px-0.5 text-[11px] font-semibold leading-tight sm:text-xs', active || done ? 'text-ink' : 'text-muted')}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ProgressBar({ value, color, className, label }: { value: number; color: string; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-ink/10', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className="h-full rounded-full" style={{ backgroundColor: color }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
    </div>
  );
}
