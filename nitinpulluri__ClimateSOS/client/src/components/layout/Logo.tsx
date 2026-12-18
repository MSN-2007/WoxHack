import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

export function Logo({
  light,
  to = '/',
  compact,
}: {
  light?: boolean;
  to?: string;
  compact?: boolean;
}) {
  return (
    <Link to={to} className="flex min-h-[44px] items-center gap-2" aria-label="ClimateSOS home">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span
        className={cn(
          'font-display text-lg font-extrabold',
          light ? 'text-white' : 'text-ink',
          compact && 'hidden sm:inline',
        )}
      >
        Climate<span className="text-accent">SOS</span>
      </span>
    </Link>
  );
}
