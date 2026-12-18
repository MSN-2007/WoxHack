import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SessionStatus } from '@/types';

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium', className)}>
      {children}
    </span>
  );
}

const STATUS: Record<SessionStatus, { label: string; cls: string; dot: string }> = {
  awaiting_analysis: { label: 'Awaiting analysis', cls: 'border-electric-500/30 bg-electric-500/10 text-electric-300', dot: 'bg-electric-400 animate-pulseRing' },
  running: { label: 'Running', cls: 'border-electric-500/30 bg-electric-500/10 text-electric-300', dot: 'bg-electric-400 animate-pulseRing' },
  completed: { label: 'Completed', cls: 'border-ink-500 bg-ink-700 text-ink-100', dot: 'bg-ink-100' },
  failed: { label: 'Failed', cls: 'border-alert-500/30 bg-alert-500/10 text-alert-400', dot: 'bg-alert-500' },
};

export function StatusBadge({ status }: { status: SessionStatus }) {
  const s = STATUS[status];
  return (
    <Badge className={s.cls}>
      <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
      {s.label}
    </Badge>
  );
}
