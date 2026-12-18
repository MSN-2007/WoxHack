import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tone = 'error' | 'info' | 'success';
const tones: Record<Tone, { box: string; icon: ReactNode }> = {
  error: { box: 'border-alert-500/40 bg-alert-500/10 text-alert-400', icon: <AlertTriangle className="h-4 w-4" /> },
  info: { box: 'border-electric-500/40 bg-electric-500/10 text-electric-300', icon: <Info className="h-4 w-4" /> },
  success: { box: 'border-electric-500/40 bg-electric-500/10 text-electric-300', icon: <CheckCircle2 className="h-4 w-4" /> },
};

interface AlertProps {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  onDismiss?: () => void;
  className?: string;
  action?: ReactNode;
}

export function Alert({ tone = 'info', title, children, onDismiss, className, action }: AlertProps) {
  const t = tones[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-lg border p-3.5 text-sm animate-fadeUp', t.box, className)}>
      <span className="mt-0.5 shrink-0">{t.icon}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium text-white">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-ink-200')}>{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button onClick={onDismiss} aria-label="Dismiss" className="shrink-0 text-ink-300 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex flex-col items-center justify-center gap-3 py-16 text-ink-300', className)}>
      <Loader2 className="h-6 w-6 animate-spin text-electric-400" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-lg bg-ink-700/70', className)} />;
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-ink-500 bg-ink-850/60 px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-ink-600 bg-ink-700 text-electric-400">{icon}</div>
      <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-300">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
