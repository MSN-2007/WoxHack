import { Check } from 'lucide-react';
import { TEST_MODES } from '@/constants/modes';
import { LensIcon } from '@/components/ui/LensIcon';
import { cn } from '@/lib/utils';
import type { TestModeId } from '@/types';

interface Props {
  value: TestModeId;
  onChange: (id: TestModeId) => void;
  disabled?: boolean;
}

export function ModeSelector({ value, onChange, disabled }: Props) {
  return (
    <div role="radiogroup" aria-label="Testing mode" className="grid gap-3 md:grid-cols-3">
      {TEST_MODES.map((m) => {
        const selected = m.id === value;
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(m.id)}
            className={cn(
              'relative rounded-xl border p-4 text-left transition-all duration-200 disabled:opacity-60',
              selected ? 'border-electric-500 bg-electric-500/10 shadow-glow' : 'border-ink-600 bg-ink-850 hover:border-ink-400',
            )}
          >
            {selected && (
              <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-electric-500 text-white">
                <Check className="h-3 w-3" aria-hidden />
              </span>
            )}
            <p className="pr-6 font-display font-semibold text-white">{m.name}</p>
            <p className="mt-0.5 text-xs text-electric-300">{m.tagline}</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-300">{m.description}</p>
            <div className="mt-3 flex items-center gap-1.5 text-ink-300">
              {m.lenses.map((l) => <LensIcon key={l} id={l} className="h-3.5 w-3.5" />)}
              <span className="ml-1 text-[11px] text-ink-400">{m.bestFor}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
