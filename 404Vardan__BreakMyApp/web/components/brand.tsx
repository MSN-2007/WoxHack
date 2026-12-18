import Link from "next/link";

/** The crash-test target mark: a quartered circle, as painted on test dummies and crash cars. */
export function CrashMark({ size = 22, tone = "hz", className = "" }: { size?: number; tone?: "hz" | "bug" | "fixed" | "dim"; className?: string }) {
  const fill = { hz: "#ffd400", bug: "#ff2e2e", fixed: "#3ddc84", dim: "#57544b" }[tone];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="11" fill="#0a0a0a" stroke={fill} strokeWidth="1.5" />
      <path d="M12 1 A11 11 0 0 1 23 12 L12 12 Z" fill={fill} />
      <path d="M12 23 A11 11 0 0 1 1 12 L12 12 Z" fill={fill} />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5">
      <CrashMark size={26} className="transition-transform duration-500 group-hover:rotate-90" />
      <span className="leading-none">
        <span className="block font-display text-[22px] font-extrabold uppercase tracking-tight">Break<span className="text-hz">My</span>App</span>
        <span className="code block text-[9px] tracking-[0.22em]">Crash test lab</span>
      </span>
    </Link>
  );
}

/** "01 // TITLE" section heading used across the lab. */
export function SectionLabel({ n, children, right }: { n?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
      {n && <span className="font-mono text-[10.5px] font-semibold text-hz">{n}</span>}
      <span className="code text-ink/85">{children}</span>
      {right && <span className="ml-auto code">{right}</span>}
    </div>
  );
}
