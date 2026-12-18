import { Link } from 'react-router-dom';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="12" fill="none" stroke="#2b8cff" strokeWidth="2" />
      <circle cx="16" cy="16" r="7" fill="none" stroke="#7cc0ff" strokeWidth="1.2" opacity=".6" />
      <circle cx="16" cy="16" r="3.2" fill="#ff4d5e" />
    </svg>
  );
}

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label="TriLens AI home">
      <LogoMark />
      <span className="font-display text-lg font-semibold tracking-tight text-white">
        TriLens <span className="text-electric-400">AI</span>
      </span>
    </Link>
  );
}
