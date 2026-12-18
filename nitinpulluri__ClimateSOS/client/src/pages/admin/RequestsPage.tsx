import { useState } from 'react';
import { ArrowDown, ArrowUp, Inbox, Search } from 'lucide-react';
import { PRIORITY_LEVELS, REQUEST_SOURCES, REQUEST_STATUSES, type HelpRequestDTO, type Paginated } from '@shared/types';
import { SOURCE_LABEL, STATUS_LABEL } from '@shared/labels';
import { api, qs } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useApi } from '@/hooks/useApi';
import { useAdmin } from '@/store/admin';
import { Button, EmptyState, ErrorState, FilterSelect, PriorityBadge, SkeletonList, StatusBadge } from '@/components/ui';
import { cn } from '@/lib/cn';

type Sort = 'priorityScore' | 'createdAt' | 'updatedAt' | 'status';
const PAGE = 15;

export default function RequestsPage() {
  const { openRequest, zones, requests } = useAdmin();
  const [f, setF] = useState({ priority: '', status: 'ACTIVE', source: '', zoneId: '', search: '' });
  const [sort, setSort] = useState<{ by: Sort; order: 'asc' | 'desc' }>({ by: 'priorityScore', order: 'desc' });
  const [page, setPage] = useState(1);
  // Refetch when filters change or when any live request changes.
  const version = requests.map((r) => r.updatedAt + r.priorityScore).join('|').length + requests.length;
  const { data, error, loading, reload } = useApi(
    () => api.get<Paginated<HelpRequestDTO>>(`/requests${qs({ ...f, sort: sort.by, order: sort.order, page, pageSize: PAGE })}`),
    [f.priority, f.status, f.source, f.zoneId, f.search, sort.by, sort.order, page, version],
  );
  const set = (k: keyof typeof f) => (v: string) => { setF({ ...f, [k]: v }); setPage(1); };
  const head = (by: Sort, label: string) => (
    <th scope="col" className="px-3 py-2 text-left">
      <button className="inline-flex items-center gap-1 font-semibold" onClick={() => setSort({ by, order: sort.by === by && sort.order === 'desc' ? 'asc' : 'desc' })}>
        {label} {sort.by === by && (sort.order === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
      </button>
    </th>
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
          <Search className="h-4 w-4 text-muted" />
          <input value={f.search} onChange={(e) => set('search')(e.target.value)} placeholder="Search name, locality, volunteer" className="w-full bg-transparent text-sm outline-none" aria-label="Search requests" />
        </label>
        <FilterSelect label="Priority" value={f.priority} onChange={set('priority')} options={[['', 'All'], ...PRIORITY_LEVELS.map((p) => [p, p] as [string, string])]} />
        <FilterSelect label="Status" value={f.status} onChange={set('status')} options={[['', 'All'], ['ACTIVE', 'Active'], ['RESOLVED', 'Resolved'], ...REQUEST_STATUSES.map((s) => [s, STATUS_LABEL[s]] as [string, string])]} />
        <FilterSelect label="Source" value={f.source} onChange={set('source')} options={[['', 'All'], ...REQUEST_SOURCES.map((s) => [s, SOURCE_LABEL[s]] as [string, string])]} />
        <FilterSelect label="Zone" value={f.zoneId} onChange={set('zoneId')} options={[['', 'All'], ...zones.map((z) => [z.id, z.name] as [string, string])]} />
      </div>
      <div className="card overflow-x-auto">
        {loading && !data ? <SkeletonList className="p-4" /> : error && !data ? <ErrorState onRetry={reload} /> : !data?.items.length ? (
          <EmptyState icon={<Inbox className="h-7 w-7" />} title="No requests match" body="Try clearing a filter." action={<Button variant="outline" onClick={() => setF({ priority: '', status: '', source: '', zoneId: '', search: '' })}>Clear filters</Button>} />
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                {head('priorityScore', 'Priority')}
                <th scope="col" className="px-3 py-2 text-left">Person</th>
                <th scope="col" className="px-3 py-2 text-left">Source</th>
                {head('status', 'Status')}
                <th scope="col" className="px-3 py-2 text-left">Volunteer</th>
                {head('createdAt', 'Created')}
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id} onClick={() => openRequest(r.id)} className={cn('cursor-pointer border-b border-line/60 transition hover:bg-white/5')} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openRequest(r.id)}>
                  <td className="px-3 py-3"><PriorityBadge level={r.priorityLevel} score={r.priorityScore} /></td>
                  <td className="px-3 py-3"><div className="font-semibold">{r.profile.fullName}</div><div className="text-xs text-muted">{r.profile.age} yrs · {r.profile.locality}</div></td>
                  <td className="px-3 py-3">{SOURCE_LABEL[r.source]}</td>
                  <td className="px-3 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-3 py-3">{r.volunteer?.name ?? <span className="text-muted">—</span>}</td>
                  <td className="px-3 py-3 text-muted">{timeAgo(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{data?.total ?? 0} requests</span>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {pages}</span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}
