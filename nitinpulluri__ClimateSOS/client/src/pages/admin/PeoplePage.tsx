import { useState } from 'react';
import { PhoneCall, Search, Siren, Users } from 'lucide-react';
import type { CitizenProfileDTO, HelpRequestDTO } from '@shared/types';
import { MOBILITY_LABEL } from '@shared/labels';
import { api, qs } from '@/lib/api';
import { notify } from '@/lib/toast';
import { timeAgo } from '@/lib/format';
import { useApi } from '@/hooks/useApi';
import { useSocketEvent } from '@/hooks/useSocket';
import { useAdmin } from '@/store/admin';
import { Badge, Button, EmptyState, ErrorState, FilterSelect, Modal, PriorityBadge, SkeletonList, Toggle } from '@/components/ui';
import { ProfileWizard, emptyProfile, toPayload } from '@/features/citizen/ProfileWizard';

const CHECKIN_COLOR = { UNKNOWN: '#94A3B8', SAFE: '#16A34A', NEEDS_HELP: '#DC2626', UNRESPONSIVE: '#EA580C' } as const;

export default function PeoplePage() {
  const { zones, openRequest, upsertRequest } = useAdmin();
  const [search, setSearch] = useState('');
  const [atRisk, setAtRisk] = useState('true');
  const [zoneId, setZoneId] = useState('');
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [withRequest, setWithRequest] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const { data, error, loading, reload } = useApi(() => api.get<CitizenProfileDTO[]>(`/profiles${qs({ search, atRisk: atRisk || undefined, zoneId })}`), [search, atRisk, zoneId]);
  useSocketEvent('profile:updated', () => void reload());

  const createRequest = async (p: CitizenProfileDTO) => {
    setBusy(p.id);
    try {
      const { request } = await api.post<{ request: HelpRequestDTO }>('/requests', { citizenProfileId: p.id, note: 'Proactive check by control room' });
      upsertRequest(request);
      notify.success(`Request created for ${p.fullName}`);
      openRequest(request.id);
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-10 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-primary">
          <Search className="h-4 w-4 text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, locality, phone" className="w-full bg-transparent text-sm outline-none" aria-label="Search people" />
        </label>
        <FilterSelect label="Show" value={atRisk} onChange={setAtRisk} options={[['true', 'Needs evacuation support'], ['', 'Everyone']]} />
        <FilterSelect label="Zone" value={zoneId} onChange={setZoneId} options={[['', 'All'], ...zones.map((z) => [z.id, z.name] as [string, string])]} />
        <Button icon={<PhoneCall className="h-4 w-4" />} onClick={() => setPhoneOpen(true)}>Register by phone call</Button>
      </div>
      <p className="text-sm text-muted">People flagged for evacuation support score 30+ on vulnerability (age, mobility, medical needs, pregnancy, infants, living alone, no vehicle, hazard zone).</p>
      {loading && !data ? <SkeletonList /> : error && !data ? <ErrorState onRetry={reload} /> : !data?.length ? (
        <div className="card"><EmptyState icon={<Users className="h-7 w-7" />} title="No one matches" body="Try another filter, or register someone who called in." /></div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {data.map((p) => (
            <li key={p.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{p.fullName}</p>
                  <p className="text-xs text-muted">{p.age} yrs · {p.locality} · reg. by {p.registeredByName}</p>
                </div>
                <PriorityBadge level={p.vulnerabilityLevel} score={p.vulnerabilityScore} />
              </div>
              <p className="mt-2 text-sm">{p.vulnerabilityBreakdown.slice(0, 4).map((b) => b.label).join(' · ') || MOBILITY_LABEL[p.mobility]}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge color={CHECKIN_COLOR[p.checkInStatus]}>{p.checkInStatus.replace('_', ' ').toLowerCase()}</Badge>
                {p.lastCheckIn && <span className="text-xs text-muted">{timeAgo(p.lastCheckIn)}</span>}
                <span className="ml-auto" />
                {p.activeRequest ? (
                  <Button size="sm" variant="outline" onClick={() => openRequest(p.activeRequest!.id)}>Open request</Button>
                ) : (
                  <Button size="sm" variant="secondary" icon={<Siren className="h-4 w-4" />} loading={busy === p.id} onClick={() => createRequest(p)}>Create request</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={phoneOpen} onClose={() => setPhoneOpen(false)} title="Register by phone call" className="max-w-2xl">
        <div className="mb-4 flex items-center justify-between rounded-xl bg-white/5 p-3 text-sm">
          <span>Also create a help request now</span>
          <Toggle checked={withRequest} onChange={setWithRequest} label="Create help request" />
        </div>
        <ProfileWizard
          initial={emptyProfile('te')}
          startAt={0}
          operator
          submitLabel="Register caller"
          onSubmit={async (v) => {
            const res = await api.post<{ profile: CitizenProfileDTO; request: HelpRequestDTO | null }>('/profiles/by-phone', { profile: toPayload(v), createRequest: withRequest });
            notify.success(`${res.profile.fullName} registered · score ${res.profile.vulnerabilityScore}`);
            setPhoneOpen(false);
            void reload();
            if (res.request) {
              upsertRequest(res.request);
              openRequest(res.request.id);
            }
          }}
        />
      </Modal>
    </div>
  );
}
