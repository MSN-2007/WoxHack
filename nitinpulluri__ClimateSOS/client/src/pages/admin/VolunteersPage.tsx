import { HandHeart } from 'lucide-react';
import { SKILL_LABEL, VEHICLE_LABEL } from '@shared/labels';
import { phoneDisplay, timeAgo } from '@/lib/format';
import { useAdmin } from '@/store/admin';
import { Badge, EmptyState, ProgressBar } from '@/components/ui';

export default function VolunteersPage() {
  const volunteers = [...useAdmin((s) => s.volunteers)].sort((a, b) => Number(b.available) - Number(a.available) || b.completedCount - a.completedCount);
  if (!volunteers.length) return <div className="card"><EmptyState icon={<HandHeart className="h-7 w-7" />} title="No volunteers yet" body="Share the app link so people can sign up as volunteers." /></div>;
  return (
    <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
      {volunteers.map((v) => (
        <li key={v.id} className="card p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold">{v.name}</p>
              <p className="text-xs text-muted">{phoneDisplay(v.phone)} · {VEHICLE_LABEL[v.vehicleType]} · seen {timeAgo(v.locationUpdatedAt)}</p>
            </div>
            <Badge color={!v.available ? '#94A3B8' : v.activeAssignmentCount ? '#2563EB' : '#16A34A'}>{!v.available ? 'Off duty' : v.activeAssignmentCount ? 'On mission' : 'Available'}</Badge>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">{v.skills.map((s) => <Badge key={s} color="#60A5FA">{SKILL_LABEL[s]}</Badge>)}</div>
          <div className="mt-3 text-xs text-muted">Load {v.activeAssignmentCount}/{v.maxCapacity} · {v.completedCount} helped</div>
          <ProgressBar className="mt-1" value={v.activeAssignmentCount / v.maxCapacity} color="#2563EB" label="Load" />
        </li>
      ))}
    </ul>
  );
}
