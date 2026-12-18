import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AnalyticsDTO } from '@shared/types';
import { SOURCE_LABEL, STATUS_LABEL, VEHICLE_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { clock } from '@/lib/format';
import { PRIORITY_COLOR } from '@/lib/theme';
import { useApi } from '@/hooks/useApi';
import { useAdmin } from '@/store/admin';
import { ErrorState, Reveal, SkeletonList } from '@/components/ui';

const axis = { stroke: '#64748B', fontSize: 12 };
const tip = { contentStyle: { background: '#18233D', border: '1px solid #22304D', borderRadius: 12 }, itemStyle: { color: '#E2E8F0' }, labelStyle: { color: '#94A3B8' } };
const MIX_COLORS = ['#F97316', '#7C3AED', '#DC2626', '#DB2777', '#F59E0B', '#2563EB', '#64748B'];

function Panel({ title, children, i }: { title: string; children: React.ReactNode; i: number }) {
  return <Reveal delay={i * 0.06}><section className="card p-4"><h2 className="mb-3 font-bold">{title}</h2><div className="h-64">{children}</div></section></Reveal>;
}

export default function AnalyticsPage() {
  const stats = useAdmin((s) => s.stats);
  const { data, error, reload } = useApi(() => api.get<AnalyticsDTO>('/analytics'), [stats]);
  if (error && !data) return <ErrorState onRetry={reload} />;
  if (!data) return <SkeletonList rows={4} />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel i={0} title="Open requests by priority">
        <ResponsiveContainer><BarChart data={data.byPriority}><CartesianGrid stroke="#22304D" vertical={false} /><XAxis dataKey="level" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} cursor={{ fill: '#ffffff08' }} /><Bar dataKey="count" radius={[8, 8, 0, 0]}>{data.byPriority.map((d) => <Cell key={d.level} fill={PRIORITY_COLOR[d.level]} />)}</Bar></BarChart></ResponsiveContainer>
      </Panel>
      <Panel i={1} title="Status funnel (requests reaching each stage)">
        <ResponsiveContainer><BarChart data={data.statusFunnel.map((d) => ({ ...d, label: d.status === 'SAFE' ? 'Resolved' : STATUS_LABEL[d.status] }))} layout="vertical" margin={{ left: 40 }}><CartesianGrid stroke="#22304D" horizontal={false} /><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="label" width={130} {...axis} /><Tooltip {...tip} cursor={{ fill: '#ffffff08' }} /><Bar dataKey="count" fill="#0F766E" radius={[0, 8, 8, 0]} /></BarChart></ResponsiveContainer>
      </Panel>
      <Panel i={2} title="Response time (minutes to reach the person)">
        <ResponsiveContainer><LineChart data={data.responseTimes.map((r) => ({ ...r, time: clock(r.at) }))}><CartesianGrid stroke="#22304D" /><XAxis dataKey="time" {...axis} /><YAxis {...axis} /><Tooltip {...tip} formatter={(v: number) => [`${v} min`, 'Response']} labelFormatter={(_, p) => p?.[0]?.payload?.label ?? ''} /><Line type="monotone" dataKey="minutes" stroke="#F97316" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer>
      </Panel>
      <Panel i={3} title="Vulnerability mix of registered people">
        <ResponsiveContainer><PieChart><Pie data={data.vulnerabilityMix} dataKey="count" nameKey="label" innerRadius={50} outerRadius={90} paddingAngle={2} label={({ label, count }) => `${label} ${count}`} labelLine={false} fontSize={11}>{data.vulnerabilityMix.map((d, i) => <Cell key={d.label} fill={MIX_COLORS[i % MIX_COLORS.length]} stroke="none" />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer>
      </Panel>
      <Panel i={4} title="Volunteer leaderboard (people helped)">
        <ResponsiveContainer><BarChart data={data.leaderboard.map((l) => ({ ...l, label: `${l.name.split(' ')[0]} · ${VEHICLE_LABEL[l.vehicleType]}` }))} layout="vertical" margin={{ left: 40 }}><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="label" width={130} {...axis} /><Tooltip {...tip} cursor={{ fill: '#ffffff08' }} /><Bar dataKey="completed" fill="#2563EB" radius={[0, 8, 8, 0]} /></BarChart></ResponsiveContainer>
      </Panel>
      <Panel i={5} title="How requests arrived">
        <ResponsiveContainer><BarChart data={data.sources.map((s) => ({ ...s, label: SOURCE_LABEL[s.source] }))}><CartesianGrid stroke="#22304D" vertical={false} /><XAxis dataKey="label" interval={0} {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} cursor={{ fill: '#ffffff08' }} /><Bar dataKey="count" fill="#7C3AED" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer>
      </Panel>
    </div>
  );
}
