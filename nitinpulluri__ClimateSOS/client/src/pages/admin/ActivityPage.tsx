import { useState } from 'react';
import { History, Search } from 'lucide-react';
import type { ActivityDTO, Paginated } from '@shared/types';
import { api, qs } from '@/lib/api';
import { clock, timeAgo } from '@/lib/format';
import { useApi } from '@/hooks/useApi';
import { useAdmin } from '@/store/admin';
import { Button, EmptyState, ErrorState, FilterSelect, SkeletonList } from '@/components/ui';
import { describe } from '@/features/admin/ActivityFeed';

export default function ActivityPage() {
  const live = useAdmin((s) => s.activity[0]?.id);
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [search, setSearch] = useState('');
  const { data, error, reload } = useApi(() => api.get<Paginated<ActivityDTO>>(`/activity${qs({ page, pageSize: 25, entityType, search })}`), [page, entityType, search, live]);
  const pages = data ? Math.max(1, Math.ceil(data.total / 25)) : 1;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3"><Search className="h-4 w-4 text-muted" /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search actions or details" className="w-full bg-transparent text-sm outline-none" aria-label="Search activity" /></label>
        <FilterSelect label="Type" value={entityType} onChange={(v) => { setEntityType(v); setPage(1); }} options={[['', 'All'], ['HelpRequest', 'Requests'], ['Alert', 'Alerts'], ['HazardZone', 'Zones'], ['CitizenProfile', 'People'], ['VolunteerProfile', 'Volunteers'], ['Shelter', 'Shelters'], ['User', 'Users']]} />
      </div>
      <div className="card">
        {!data ? (error ? <ErrorState onRetry={reload} /> : <SkeletonList className="p-4" />) : !data.items.length ? <EmptyState icon={<History className="h-7 w-7" />} title="Nothing logged yet" /> : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase text-muted"><tr><th className="px-4 py-2">Time</th><th className="px-4 py-2">Who</th><th className="px-4 py-2">What</th></tr></thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id} className="border-b border-line/60"><td className="whitespace-nowrap px-4 py-2 text-muted" title={a.createdAt}>{clock(a.createdAt)} · {timeAgo(a.createdAt)}</td><td className="px-4 py-2">{a.actorName ?? 'System'}</td><td className="px-4 py-2">{describe(a)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 text-sm text-muted"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {pages}</span><Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>
    </div>
  );
}
