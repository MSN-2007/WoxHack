import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { Siren } from 'lucide-react';
import { useT } from '@/i18n';

const HOLD_MS = 2000;
const R = 92;
const C = 2 * Math.PI * R;

/**
 * Press-and-hold SOS: a ring fills over 2 seconds so it can't be sent by accident.
 * Works with mouse, touch, pen and keyboard (hold Space/Enter).
 */
export function SosButton({ onFire, disabled }: { onFire: () => void; disabled?: boolean }) {
  const t = useT();
  const ring = useAnimationControls();
  const [holding, setHolding] = useState(false);
  const timer = useRef<number>();

  const start = () => {
    if (disabled || holding) return;
    setHolding(true);
    navigator.vibrate?.(30);
    void ring.start({ strokeDashoffset: 0, transition: { duration: HOLD_MS / 1000, ease: 'linear' } });
    timer.current = window.setTimeout(() => {
      setHolding(false);
      navigator.vibrate?.([80, 60, 80]);
      ring.set({ strokeDashoffset: C });
      onFire();
    }, HOLD_MS);
  };
  const cancel = () => {
    if (!holding) return;
    window.clearTimeout(timer.current);
    setHolding(false);
    void ring.start({ strokeDashoffset: C, transition: { duration: 0.3 } });
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-56 w-56">
        <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="100" cy="100" r={R} stroke="rgb(220 38 38 / 0.15)" strokeWidth="10" fill="none" />
          <motion.circle cx="100" cy="100" r={R} stroke="#DC2626" strokeWidth="10" strokeLinecap="round" fill="none" strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={ring} />
        </svg>
        <motion.button
          type="button"
          aria-label={`${t('sosTitle')}. ${t('sosHold')}`}
          disabled={disabled}
          onPointerDown={start}
          onPointerUp={cancel}
          onPointerLeave={cancel}
          onPointerCancel={cancel}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), start())}
          onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancel()}
          animate={{ scale: holding ? 0.94 : 1 }}
          className={`absolute inset-5 grid touch-none select-none place-items-center rounded-full bg-gradient-to-b from-red-500 to-red-700 text-white shadow-2xl disabled:opacity-50 ${holding ? '' : 'animate-heartbeat'}`}
        >
          <span className="flex flex-col items-center">
            <Siren className="h-10 w-10" aria-hidden />
            <span className="font-display text-4xl font-extrabold tracking-wide">SOS</span>
          </span>
        </motion.button>
      </div>
      <p className="mt-2 text-center font-semibold text-muted" aria-live="polite">{holding ? t('sosHolding') : t('sosHold')}</p>
    </div>
  );
}
