import { create } from 'zustand';
import type { ActivityDTO, AlertDTO, DashboardStats, HazardZoneDTO, HelpRequestDTO, Paginated, ShelterDTO, VolunteerDTO } from '@shared/types';
import { api } from '@/lib/api';

/**
 * Live control-room state. Loaded once by AdminLayout, then kept current by
 * socket events, so every admin page updates without a refresh.
 */
interface AdminState {
  loaded: boolean;
  requests: HelpRequestDTO[];
  volunteers: VolunteerDTO[];
  shelters: ShelterDTO[];
  zones: HazardZoneDTO[];
  alerts: AlertDTO[];
  stats: DashboardStats | null;
  activity: ActivityDTO[];
  flash: Record<string, number>;
  openRequestId: string | null;
  load: () => Promise<void>;
  upsertRequest: (r: HelpRequestDTO) => void;
  patch: (p: Partial<AdminState>) => void;
  openRequest: (id: string | null) => void;
}

const upsert = <T extends { id: string }>(list: T[], item: T) => {
  const i = list.findIndex((x) => x.id === item.id);
  return i === -1 ? [item, ...list] : list.map((x) => (x.id === item.id ? item : x));
};
export { upsert };

export const useAdmin = create<AdminState>((set, get) => ({
  loaded: false,
  requests: [],
  volunteers: [],
  shelters: [],
  zones: [],
  alerts: [],
  stats: null,
  activity: [],
  flash: {},
  openRequestId: null,
  load: async () => {
    const [reqs, recent, volunteers, shelters, zones, alerts, stats, activity] = await Promise.all([
      api.get<Paginated<HelpRequestDTO>>('/requests?status=ACTIVE&pageSize=200'),
      api.get<Paginated<HelpRequestDTO>>('/requests?status=RESOLVED&pageSize=30&sort=updatedAt'),
      api.get<VolunteerDTO[]>('/volunteers'),
      api.get<ShelterDTO[]>('/shelters'),
      api.get<HazardZoneDTO[]>('/zones'),
      api.get<AlertDTO[]>('/alerts'),
      api.get<DashboardStats>('/stats'),
      api.get<Paginated<ActivityDTO>>('/activity?pageSize=30'),
    ]);
    set({ loaded: true, requests: [...reqs.items, ...recent.items], volunteers, shelters, zones, alerts, stats, activity: activity.items });
  },
  upsertRequest: (r) => {
    const isNewCritical = r.priorityLevel === 'CRITICAL' && !get().requests.some((x) => x.id === r.id);
    set((s) => ({ requests: upsert(s.requests, r), flash: isNewCritical ? { ...s.flash, [r.id]: Date.now() } : s.flash }));
  },
  patch: (p) => set(p),
  openRequest: (id) => set({ openRequestId: id }),
}));

export const isActive = (r: HelpRequestDTO) => !['EVACUATED', 'SAFE', 'CANCELLED'].includes(r.status);
export const byPriority = (a: HelpRequestDTO, b: HelpRequestDTO) => b.priorityScore - a.priorityScore || a.createdAt.localeCompare(b.createdAt);
