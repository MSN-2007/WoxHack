import { motion, AnimatePresence } from 'framer-motion';
import type { ActivityDTO } from '@shared/types';
import { timeAgo } from '@/lib/format';
import { useNow } from '@/hooks/useNow';

/** "request.status.evacuated" → readable sentence with the key detail. */
export function describe(a: ActivityDTO): string {
  const d = a.details ?? {};
  const person = typeof d.person === 'string' ? d.person : '';
  const verb = a.action.replace(/^[a-z]+\./, '').replace(/[._]/g, ' ');
  const extra = typeof d.message === 'string' ? d.message : typeof d.volunteer === 'string' ? `→ ${d.volunteer}` : typeof d.zone === 'string' ? d.zone : typeof d.name === 'string' ? d.name : '';
  return [a.entityType === 'HelpRequest' ? 'Request' : a.entityType.replace(/([a-z])([A-Z])/g, '$1 $2'), verb, person && `· ${person}`, extra && `· ${extra}`].filter(Boolean).join(' ');
}

export function ActivityFeed({ items, limit = 12 }: { items: ActivityDTO[]; limit?: number }) {
  const now = useNow(30000);
  return (
    <ul className="space-y-2">
      <AnimatePresence initial={false}>
        {items.slice(0, limit).map((a) => (
          <motion.li key={a.id} layout initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
            <p className="leading-snug">{describe(a)}</p>
            <p className="text-xs text-muted">{a.actorName ?? 'System'} · {timeAgo(a.createdAt, now)}</p>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
