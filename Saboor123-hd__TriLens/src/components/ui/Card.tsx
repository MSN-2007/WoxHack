import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ className, interactive, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-ink-600/70 bg-ink-800/70 backdrop-blur-sm',
        interactive && 'transition-all duration-300 hover:-translate-y-0.5 hover:border-electric-500/50 hover:bg-ink-800',
        className,
      )}
      {...rest}
    />
  );
}
