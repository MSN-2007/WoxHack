import type { ReactNode } from 'react';
import type { PriorityLevel, RequestStatus } from '@shared/types';
import { PRIORITY_LABEL, STATUS_LABEL } from '@shared/labels';
import { PRIORITY_COLOR, STATUS_COLOR } from '@/lib/theme';
import { cn } from '@/lib/cn';

export function Badge({ children, color, className, icon }: { children: ReactNode; color?: string; className?: string; icon?: ReactNode }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', className)}
      style={color ? { color, backgroundColor: `${color}1F`, boxShadow: `inset 0 0 0 1px ${color}33` } : undefined}
    >
      {icon}
      {children}
    </span>
  );
}

export const PriorityBadge = ({ level, score, label }: { level: PriorityLevel; score?: number; label?: string }) => (
  <Badge color={PRIORITY_COLOR[level]}>
    <span className="h-1.5 w-1.5 rounded-full" style={{ background: PRIORITY_COLOR[level] }} aria-hidden />
    {label ?? PRIORITY_LABEL[level]}
    {score !== undefined && <span className="tabular-nums opacity-80">· {score}</span>}
  </Badge>
);

export const StatusBadge = ({ status, label }: { status: RequestStatus; label?: string }) => <Badge color={STATUS_COLOR[status]}>{label ?? STATUS_LABEL[status]}</Badge>;
