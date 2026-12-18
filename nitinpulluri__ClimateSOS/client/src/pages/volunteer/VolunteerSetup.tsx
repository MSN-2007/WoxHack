import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bike, Car, Crosshair, Ship, Truck, Footprints } from 'lucide-react';
import { SKILLS, VEHICLE_TYPES, type Skill, type VehicleType, type VolunteerDTO } from '@shared/types';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useAuth } from '@/store/auth';
import { useOutletContext } from 'react-router-dom';
import type { VolunteerCtx } from '@/components/layout/VolunteerLayout';
import { useVT } from '@/i18n/volunteer';
import { Button, Card, Chip, ToggleCard } from '@/components/ui';
import { BaseMap, HYDERABAD, Marker, Recenter, homeIcon } from '@/components/map';

const VEHICLE_ICON: Record<VehicleType, typeof Car> = { NONE: Footprints, BIKE: Bike, CAR: Car, VAN: Truck, BOAT: Ship };

export default function VolunteerSetup() {
  const navigate = useNavigate();
  const t = useVT();
  const ctx = useOutletContext<Partial<VolunteerCtx>>() ?? {};
  const existing = ctx.overview?.profile;
  const { user, setUser } = useAuth();
  const geo = useGeolocation();
  const [pos, setPos] = useState<[number, number]>(existing ? [existing.lat, existing.lng] : HYDERABAD);
  const [vehicle, setVehicle] = useState<VehicleType>(existing?.vehicleType ?? 'NONE');
  const [skills, setSkills] = useState<Skill[]>(existing?.skills ?? []);
  const [capacity, setCapacity] = useState(existing?.maxCapacity ?? 2);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const v = await api.put<VolunteerDTO>('/volunteer/profile', { lat: pos[0], lng: pos[1], vehicleType: vehicle, skills, maxCapacity: capacity, available: existing?.available ?? true });
      if (user) setUser({ ...user, volunteerProfileId: v.id });
      notify.success(t('registered'), t('registeredHint'));
      await ctx.reload?.();
      navigate('/volunteer');
    } catch (err) {
      notify.error(err, save);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">{existing ? t('updateDetails') : t('become')}</h1>
      <Card className="p-5">
        <h2 className="font-bold">{t('yourVehicle')}</h2>
        <p className="text-sm text-muted">{t('vehicleHint')}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {VEHICLE_TYPES.map((vt) => {
            const Icon = VEHICLE_ICON[vt];
            return <ToggleCard key={vt} selected={vehicle === vt} onClick={() => setVehicle(vt)} icon={<Icon className="h-6 w-6" />} title={t.vehicle(vt)} color="#2563EB" />;
          })}
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="font-bold">{t('skills')}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {SKILLS.map((s) => <Chip key={s} selected={skills.includes(s)} onClick={() => setSkills(skills.includes(s) ? skills.filter((x) => x !== s) : [...skills, s])}>{t.skill(s)}</Chip>)}
        </div>
        <h2 className="mt-5 font-bold">{t('capacity')}</h2>
        <div className="mt-2 flex gap-2">{[1, 2, 3, 4, 5].map((n) => <Chip key={n} selected={capacity === n} onClick={() => setCapacity(n)}>{n}</Chip>)}</div>
      </Card>
      <Card className="p-5">
        <h2 className="font-bold">{t('whereNow')}</h2>
        <Button variant="secondary" className="mt-3 w-full" icon={<Crosshair className="h-5 w-5" />} loading={geo.state === 'locating'} onClick={async () => { const p = await geo.locate(); if (p) setPos([p.lat, p.lng]); else notify.info(t('noGps')); }}>
          {t('useLocation')}
        </Button>
        <p className="mt-2 text-center text-sm text-muted">{t('orTap')}</p>
        <div className="mt-2 h-64 overflow-hidden rounded-xl border border-line">
          <BaseMap center={pos} onClick={(lat, lng) => setPos([lat, lng])}>
            <Marker position={pos} icon={homeIcon()} />
            <Recenter to={pos} />
          </BaseMap>
        </div>
      </Card>
      <Button size="xl" className="w-full" loading={saving} onClick={save}>{existing ? t('saveChanges') : t('start')}</Button>
    </div>
  );
}
