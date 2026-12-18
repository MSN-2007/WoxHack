import { ShieldAlert, Cpu, TrendingUp } from 'lucide-react';
import type { LensId } from '@/types';

export function LensIcon({ id, className = 'h-5 w-5' }: { id: LensId; className?: string }) {
  if (id === 'security') return <ShieldAlert className={className} aria-hidden />;
  if (id === 'technical') return <Cpu className={className} aria-hidden />;
  return <TrendingUp className={className} aria-hidden />;
}
