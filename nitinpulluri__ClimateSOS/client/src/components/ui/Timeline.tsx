import { motion } from 'framer-motion';
import type { RequestEventDTO, ScoreItem } from '@shared/types';
import { clock, timeAgo } from '@/lib/format';
import { COLORS } from '@/lib/theme';

const DOT: Record<string, string> = {
  CREATED: COLORS.accent,
  ESCALATED: COLORS.critical,
  ASSIGNED: COLORS.volunteer,
  ACCEPTED: COLORS.volunteer,
  EN_ROUTE: COLORS.volunteer,
  REACHED: COLORS.shelter,
  EVACUATED: COLORS.low,
  SAFE: COLORS.low,
  DECLINED: COLORS.high,
  CANCELLED: COLORS.muted,
  NOTE: COLORS.muted,
};

/** Vertical timeline of a request's events. */
export function Timeline({ events }: { events: RequestEventDTO[] }) {
  return (
    <ol className="relative ml-2 border-l-2 border-line">
      {events.map((e, i) => (
        <motion.li key={e.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative pb-4 pl-5 last:pb-0">
          <span className="absolute -left-[7px] top-1 h-3 w-3 rounded-full ring-4 ring-surface" style={{ background: DOT[e.type] ?? COLORS.primary }} />
          <p className="text-sm font-medium leading-snug">{e.message}</p>
          <p className="text-xs text-muted">
            {clock(e.createdAt)} · {timeAgo(e.createdAt)}
            {e.actorName ? ` · ${e.actorName}` : ''}
          </p>
        </motion.li>
      ))}
    </ol>
  );
}

/** Score breakdown as small horizontal bars. */
export function ScoreBars({ items }: { items: ScoreItem[] }) {
  const max = Math.max(40, ...items.map((i) => i.points));
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={it.label} className="text-sm">
          <div className="flex justify-between gap-2">
            <span>{it.label}</span>
            <span className="font-semibold tabular-nums">+{it.points}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-ink/10">
            <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${(it.points / max) * 100}%` }} transition={{ delay: i * 0.05, duration: 0.5 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
