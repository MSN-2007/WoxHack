import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap';
const variants: Record<Variant, string> = {
  primary: 'bg-electric-500 text-white hover:bg-electric-400 hover:shadow-glow active:scale-[.98]',
  secondary: 'bg-ink-700 text-ink-100 border border-ink-600 hover:border-electric-500/60 hover:bg-ink-600/60',
  ghost: 'text-ink-200 hover:text-white hover:bg-ink-700/60',
  danger: 'bg-alert-500/10 text-alert-400 border border-alert-500/30 hover:bg-alert-500/20',
};
const sizes: Record<Size, string> = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-base' };

const styles = (v: Variant, s: Size, extra?: string) => cn(base, variants[v], sizes[s], extra);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref,
) {
  return (
    <button ref={ref} className={styles(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

interface ButtonLinkProps extends LinkProps {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
}

export function ButtonLink({ variant = 'primary', size = 'md', icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={styles(variant, size, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
