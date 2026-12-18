import { useEffect, useState } from 'react';
import { Megaphone, Siren, Trash2, Zap } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { AlertDTO, GeoPolygon } from '@shared/types';
import { HAZARD_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { timeAgo } from '@/lib/format';
import { useNow } from '@/hooks/useNow';
import { useAdmin } from '@/store/admin';
import { Badge, Button, FilterSelect, Input, Textarea, Toggle } from '@/components/ui';
import { BaseMap, DrawControl, ZoneShape } from '@/components/map';
import { ZoneModal } from '@/features/admin/ZoneModal';

const TEMPLATES = {
  evacuate: {
    title: 'Flood warning — move to higher ground now',
    en: 'The Musi River is overflowing. Move to the upper floor or the nearest shelter now. Tell us if you are safe or need help.',
    te: 'మూసీ నది పొంగిపొర్లుతోంది. వెంటనే పై అంతస్తుకు లేదా దగ్గరి ఆశ్రయ కేంద్రానికి వెళ్ళండి. మీరు సురక్షితంగా ఉన్నారా లేదా సహాయం కావాలా తెలియజేయండి.',
    hi: 'मूसी नदी उफान पर है। तुरंत ऊपरी मंज़िल या नज़दीकी आश्रय में जाएं। बताएं कि आप सुरक्षित हैं या मदद चाहिए।',
  },
  prepare: {
    title: 'Heavy rain expected — be ready to leave',
    en: 'Heavy rain is expected tonight. Keep medicines, documents and a phone charger ready. Tell us if you are safe or need help.',
    te: 'ఈ రాత్రి భారీ వర్షం కురిసే అవకాశం ఉంది. మందులు, పత్రాలు, ఫోన్ ఛార్జర్ సిద్ధంగా ఉంచుకోండి. మీరు సురక్షితంగా ఉన్నారా లేదా సహాయం కావాలా తెలియజేయండి.',
    hi: 'आज रात भारी बारिश की संभावना है। दवाइयाँ, दस्तावेज़ और फ़ोन चार्जर तैयार रखें। बताएं कि आप सुरक्षित हैं या मदद चाहिए।',
  },
};

function CheckInPanel({ a }: { a: AlertDTO }) {
  const now = useNow(1000);
  const [busy, setBusy] = useState(false);
  const left = Math.max(0, Math.round((new Date(a.deadlineAt).getTime() - now) / 1000));
  const c = a.counts;
  const data = [
    { name: 'Safe', value: c.safe, color: '#16A34A' },
    { name: 'Need help', value: c.needHelp, color: '#DC2626' },
    { name: 'Unresponsive', value: c.unresponsive, color: '#EA580C' },
    { name: 'Awaiting', value: c.awaiting, color: '#64748B' },
  ].filter((d) => d.value > 0);
  const escalate = async () => {
    setBusy(true);
    try {
      await api.post(`/alerts/${a.id}/escalate`);
      notify.success('Escalated silent people');
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{a.title}</p>
          <p className="text-xs text-muted">{a.hazardZoneName} · sent {timeAgo(a.sentAt)}</p>
        </div>
        {a.escalatedAt ? <Badge color="#EA580C">Escalated</Badge> : <Badge color="#F59E0B">Deadline in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</Badge>}
      </div>
      <p className="mt-3 text-sm font-semibold" aria-live="polite">
        {c.total} in zone · <span className="text-green-400">{c.safe} safe</span> · <span className="text-red-400">{c.needHelp} need help</span> · <span className="text-orange-400">{c.unresponsive} unresponsive</span>{c.awaiting ? ` · ${c.awaiting} awaiting` : ''}
      </p>
      <div className="h-44">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={2} isAnimationActive>
              {data.map((d) => <Cell key={d.name} fill={d.color} stroke="none" />)}
            </Pie>
            <Tooltip contentStyle={{ background: '#18233D', border: '1px solid #22304D', borderRadius: 12 }} itemStyle={{ color: '#E2E8F0' }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {!a.escalatedAt && c.awaiting > 0 && <Button size="sm" variant="outline" icon={<Zap className="h-4 w-4" />} loading={busy} onClick={escalate}>Escalate now</Button>}
    </div>
  );
}

export default function AlertsPage() {
  const { zones, alerts } = useAdmin();
  const [drawn, setDrawn] = useState<GeoPolygon | null>(null);
  const [zoneId, setZoneId] = useState('');
  const [tpl, setTpl] = useState<keyof typeof TEMPLATES>('evacuate');
  const [form, setForm] = useState({ title: TEMPLATES.evacuate.title, messageEn: TEMPLATES.evacuate.en, messageTe: TEMPLATES.evacuate.te, messageHi: TEMPLATES.evacuate.hi, checkInDeadlineMinutes: 2 });
  const [sending, setSending] = useState(false);
  const activeZones = zones.filter((z) => z.active);
  useEffect(() => { if (!zoneId && activeZones[0]) setZoneId(activeZones[0].id); }, [activeZones, zoneId]);

  const applyTemplate = (k: keyof typeof TEMPLATES) => {
    setTpl(k);
    const t = TEMPLATES[k];
    setForm({ ...form, title: t.title, messageEn: t.en, messageTe: t.te, messageHi: t.hi });
  };
  const broadcast = async () => {
    setSending(true);
    try {
      const a = await api.post<AlertDTO>('/alerts', { ...form, hazardZoneId: zoneId });
      notify.success(`Alert sent to ${a.counts.total} people`, `Check-in deadline ${form.checkInDeadlineMinutes} min`);
    } catch (err) {
      notify.error(err);
    } finally {
      setSending(false);
    }
  };
  const toggleZone = (id: string, active: boolean) => api.patch(`/zones/${id}`, { active }).then(() => notify.success(active ? 'Zone activated' : 'Zone deactivated'), (e) => notify.error(e));
  const removeZone = (id: string) => api.del(`/zones/${id}`).then(() => notify.success('Zone deleted'), (e) => notify.error(e));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <div className="card overflow-hidden">
          <div className="border-b border-line p-4"><h2 className="font-bold">Hazard zones</h2><p className="text-xs text-muted">Draw a polygon or rectangle with the tools on the map.</p></div>
          <div className="h-72"><BaseMap zoom={12}>{zones.map((z) => <ZoneShape key={z.id} z={z} />)}<DrawControl onCreated={setDrawn} /></BaseMap></div>
          <ul className="divide-y divide-line">
            {zones.map((z) => (
              <li key={z.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><p className="font-semibold">{z.name}</p><p className="text-xs text-muted">{HAZARD_LABEL[z.type]} · severity {z.severity} · {z.peopleInside} people inside</p></div>
                <Toggle checked={z.active} onChange={(v) => toggleZone(z.id, v)} label={`${z.name} active`} />
                <button aria-label={`Delete ${z.name}`} onClick={() => removeZone(z.id)} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-critical/15 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </div>
        <div className="card space-y-3 p-4">
          <h2 className="flex items-center gap-2 font-bold"><Megaphone className="h-5 w-5 text-accent" /> Broadcast alert</h2>
          <div className="flex flex-wrap gap-2">
            <FilterSelect label="Zone" value={zoneId} onChange={setZoneId} options={activeZones.map((z) => [z.id, `${z.name} (${z.peopleInside})`] as [string, string])} />
            <FilterSelect label="Template" value={tpl} onChange={(v) => applyTemplate(v as keyof typeof TEMPLATES)} options={[['evacuate', 'Evacuate now'], ['prepare', 'Be ready']]} />
          </div>
          <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Textarea label="Message (English)" value={form.messageEn} onChange={(e) => setForm({ ...form, messageEn: e.target.value })} />
          <Textarea label="సందేశం (Telugu)" value={form.messageTe} onChange={(e) => setForm({ ...form, messageTe: e.target.value })} />
          <Textarea label="संदेश (Hindi)" value={form.messageHi} onChange={(e) => setForm({ ...form, messageHi: e.target.value })} />
          <Input label="Check-in deadline (minutes)" type="number" min={0.5} step={0.5} value={form.checkInDeadlineMinutes} onChange={(e) => setForm({ ...form, checkInDeadlineMinutes: +e.target.value })} hint="People who don't answer by then are flagged automatically." />
          <Button size="lg" variant="danger" className="w-full" icon={<Siren className="h-5 w-5" />} loading={sending} disabled={!zoneId} onClick={broadcast}>Broadcast to everyone in zone</Button>
        </div>
      </div>
      <div className="space-y-4">
        <h2 className="font-bold">Live check-ins</h2>
        {alerts.length === 0 ? <p className="text-sm text-muted">No alerts sent yet.</p> : alerts.slice(0, 5).map((a) => <CheckInPanel key={a.id} a={a} />)}
      </div>
      <ZoneModal polygon={drawn} onClose={(z) => { setDrawn(null); if (z) setZoneId(z.id); }} />
    </div>
  );
}
