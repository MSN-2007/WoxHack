import { useId } from 'react';
import { cn } from '@/lib/utils';

interface FormFieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
  value: string;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
  className?: string;
  name?: string;
}

export function FormField({
  label, hint, error, required, multiline, rows = 3, value, max, placeholder, disabled, onChange, onBlur, className, name,
}: FormFieldProps) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined;
  const shared = {
    id,
    name,
    value,
    placeholder,
    disabled,
    onBlur,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    'aria-required': required || undefined,
    className: cn(
      'w-full rounded-lg border bg-ink-900/80 px-3.5 py-2.5 text-sm text-ink-100 placeholder:text-ink-400 transition-colors',
      'hover:border-ink-500 focus:border-electric-500 focus:outline-none focus:ring-2 focus:ring-electric-500/30 disabled:opacity-60',
      error ? 'border-alert-500/70 focus:border-alert-500 focus:ring-alert-500/30' : 'border-ink-600',
    ),
  };
  const count = value.trim().length;

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink-100">
          {label} {required ? <span className="text-alert-400" aria-hidden>*</span> : <span className="text-xs font-normal text-ink-400">(optional)</span>}
        </label>
        {max && (
          <span className={cn('font-mono text-[11px]', count > max ? 'text-alert-400' : 'text-ink-400')}>
            {count}/{max}
          </span>
        )}
      </div>
      {multiline ? (
        <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} className={cn(shared.className, 'resize-y')} />
      ) : (
        <input {...shared} type="text" onChange={(e) => onChange(e.target.value)} />
      )}
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-xs text-alert-400">{error}</p>
      ) : (
        hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-400">{hint}</p>
      )}
    </div>
  );
}
