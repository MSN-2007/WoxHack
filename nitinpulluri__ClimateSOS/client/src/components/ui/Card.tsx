import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';

/** Surface card. `interactive` adds hover lift, primary glow and press feedback. */
export function Card({
  children,
  className,
  interactive,
  onClick,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
  as?: 'div' | 'section' | 'article' | 'li';
}) {
  const Comp = motion[as];
  return (
    <Comp
      onClick={onClick}
      onKeyDown={onClick ? (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? 'button' : undefined}
      whileHover={interactive ? { y: -3, boxShadow: '0 0 0 1px rgb(15 118 110 / 0.45), 0 12px 30px rgb(15 118 110 / 0.16)' } : undefined}
      whileTap={interactive ? { scale: 0.985 } : undefined}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={cn('card', interactive && 'cursor-pointer', className)}
    >
      {children}
    </Comp>
  );
}
