import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Inbox } from 'lucide-react';
import { useState } from 'react';
import { SOURCE_LABEL, STATUS_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { timeAgo } from '@/lib/format';
import { PRIORITY_COLOR } from '@/lib/theme';
import { useAdmin, isActive, byPriority } from '@/store/admin';
import { useNow } from '@/hooks/useNow';
import { Button, EmptyState } from '@/components/ui';
import { cn } from '@/lib/cn';

/** Live queue, most urgent first. New CRITICAL requests flash briefly. */
export function PriorityQueue({ limit = 30 }: { limit?: number }) {
  const { requests, openRequest, flash } = useAdmin();
  const now = useNow(30000);
  const [bulk, setBulk] = useState(false);
  const queue = requests.filter(isActive).sort(byPriority).slice(0, limit);
  const pendingCritical = requests.filter((r) => r.status === 'PENDING' && r.priorityLevel === 'CRITICAL').length;

  const autoAll = async () => {
    setBulk(true);
    try {
      const res = await api.post<{ assigned: number; skipped: number }>('/requests/auto-assign-critical');
      notify.success(`Assigned ${res.assigned} critical request${res.assigned === 1 ? '' : 's'}`, res.skipped ? `${res.skipped} had no suitable volunteer` : undefined);
    } catch (err) {
      notify.error(err);
    } finally {
      setBulk(false);
    }
  };

  return (
    <div className="card flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line p-4">
        <h2 className="font-bold">Priority queue</h2>
        <Button size="sm" variant="accent" icon={<Bot className="h-4 w-4" />} loading={bulk} disabled={!pendingCritical} onClick={autoAll}>Auto-assign CRITICAL ({pendingCritical})</Button>
      </div>
      {queue.length === 0 ? (
        <EmptyState icon={<Inbox className="h-7 w-7" />} title="Queue is clear" body="No one is waiting for help right now." />
      ) : (
        <ul className="scrollbar-thin flex-1 divide-y divide-line overflow-y-auto">
          <AnimatePresence initial={false}>
            {queue.map((r) => (
              <motion.li key={r.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0 }} className={cn(flash[r.id] && now - flash[r.id] < 3000 && 'flash-critical')}>
                <button onClick={() => openRequest(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-white" style={{ background: PRIORITY_COLOR[r.priorityLevel] }}>{r.priorityScore}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.profile.fullName}</span>
                    <span className="block truncate text-xs text-muted">{r.profile.locality} · {SOURCE_LABEL[r.source]} · {timeAgo(r.createdAt, now)}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs font-semibold" style={{ color: r.status === 'PENDING' ? '#FB923C' : '#60A5FA' }}>{STATUS_LABEL[r.status]}</span>
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
