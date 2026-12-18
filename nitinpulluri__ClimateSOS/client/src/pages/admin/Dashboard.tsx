import { AlertOctagon, Clock, HandHeart, House, Timer } from 'lucide-react';
import { useAdmin } from '@/store/admin';
import { StatCard } from '@/components/ui';
import { AdminMap } from '@/features/admin/AdminMap';
import { PriorityQueue } from '@/features/admin/PriorityQueue';
import { ActivityFeed } from '@/features/admin/ActivityFeed';

export default function Dashboard() {
  const { stats, activity, alerts } = useAdmin();
  const latest = alerts[0];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Pending" value={stats?.pending ?? null} icon={<Clock className="h-6 w-6" />} color="#EA580C" hint={`${stats?.activeRequests ?? 0} active in total`} />
        <StatCard label="Critical" value={stats?.critical ?? null} icon={<AlertOctagon className="h-6 w-6" />} color="#DC2626" hint={`${stats?.peopleAtRisk ?? 0} people at risk`} />
        <StatCard label="Volunteers available" value={stats?.volunteersAvailable ?? null} icon={<HandHeart className="h-6 w-6" />} color="#2563EB" hint={`of ${stats?.volunteersTotal ?? 0}`} />
        <StatCard label="In shelters" value={stats?.inShelters ?? null} icon={<House className="h-6 w-6" />} color="#7C3AED" hint={`capacity ${stats?.shelterCapacity ?? 0}`} />
        <StatCard label="Avg response" value={stats?.avgResponseMinutes ?? null} decimals={1} suffix="min" icon={<Timer className="h-6 w-6" />} color="#16A34A" hint={`${stats?.resolvedToday ?? 0} resolved today`} />
      </div>
      {latest && (
        <div className="card flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
          <span className="font-semibold">Latest alert: {latest.title}</span>
          <span className="text-muted">{latest.counts.total} in zone · <b className="text-green-400">{latest.counts.safe} safe</b> · <b className="text-red-400">{latest.counts.needHelp} need help</b> · <b className="text-orange-400">{latest.counts.unresponsive} unresponsive</b>{latest.counts.awaiting ? ` · ${latest.counts.awaiting} awaiting` : ''}</span>
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <AdminMap className="h-[520px]" />
        <div className="h-[520px]"><PriorityQueue /></div>
      </div>
      <div className="card p-4">
        <h2 className="mb-3 font-bold">Live activity</h2>
        <ActivityFeed items={activity} limit={10} />
      </div>
    </div>
  );
}
