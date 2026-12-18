import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

interface FieldProps {
  label: string;
  error?: string;
  valid?: boolean;
  hint?: string;
}

const shake = { x: [0, -8, 8, -6, 6, 0], transition: { duration: 0.4 } };
const fieldCls = (error?: string) =>
  cn(
    'peer w-full rounded-xl border bg-surface px-3.5 pb-2 pt-6 text-base text-ink outline-none transition',
    'focus:border-primary focus:ring-4 focus:ring-primary/15',
    error ? 'border-critical' : 'border-line',
  );

function Wrap({ error, valid, hint, children, id }: Omit<FieldProps, 'label'> & { children: ReactNode; id: string }) {
  return (
    <div>
      <motion.div className="relative" animate={error ? shake : undefined} key={error ?? 'ok'}>
        {children}
        {valid && !error && <Check className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-low" aria-hidden />}
      </motion.div>
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1 text-sm text-critical">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

const floating =
  'pointer-events-none absolute left-3.5 top-4 origin-left text-base text-muted transition-all peer-focus:top-1.5 peer-focus:text-xs peer-focus:text-primary peer-[:not(:placeholder-shown)]:top-1.5 peer-[:not(:placeholder-shown)]:text-xs';

/** Floating-label input with animated focus ring, error shake and success tick. */
export const Input = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(function Input(
  { label, error, valid, hint, className, ...rest },
  ref,
) {
  const id = useId();
  return (
    <Wrap error={error} valid={valid} hint={hint} id={id}>
      <input ref={ref} id={id} placeholder=" " aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} className={cn(fieldCls(error), className)} {...rest} />
      <label htmlFor={id} className={floating}>
        {label}
      </label>
    </Wrap>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { label, error, hint, className, ...rest },
  ref,
) {
  const id = useId();
  return (
    <Wrap error={error} hint={hint} id={id}>
      <textarea ref={ref} id={id} placeholder=" " rows={3} aria-invalid={!!error} className={cn(fieldCls(error), 'resize-none', className)} {...rest} />
      <label htmlFor={id} className={floating}>
        {label}
      </label>
    </Wrap>
  );
});

export const Select = forwardRef<HTMLSelectElement, FieldProps & SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { label, error, hint, className, children, ...rest },
  ref,
) {
  const id = useId();
  return (
    <Wrap error={error} hint={hint} id={id}>
      <select ref={ref} id={id} aria-invalid={!!error} className={cn(fieldCls(error), 'appearance-none pr-8', className)} {...rest}>
        {children}
      </select>
      <label htmlFor={id} className="pointer-events-none absolute left-3.5 top-1.5 text-xs text-muted">
        {label}
      </label>
    </Wrap>
  );
});

/** Compact select for filter bars (no floating label). */
export function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  const [focus, setFocus] = useState(false);
  return (
    <label className={cn('flex h-10 items-center gap-2 rounded-xl border bg-surface px-3 text-sm transition', focus ? 'border-primary ring-4 ring-primary/15' : 'border-line')}>
      <span className="text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} className="bg-transparent font-medium text-ink outline-none">
        {options.map(([v, l]) => (
          <option key={v} value={v} className="bg-surface">
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
