import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, HandHeart, HeartPulse, MapPinned, Radio, ShieldCheck, Siren, Users } from 'lucide-react';
import type { PublicStats } from '@shared/types';
import { api } from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { useSocketEvent } from '@/hooks/useSocket';
import { AnimatedNumber, Button, Card, PageTransition, Reveal, Skeleton } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { homeFor, useAuth } from '@/store/auth';

/** Stylised Musi river map with softly pulsing people who need help. */
function HeroMap() {
  const dots = [
    [90, 150, '#DC2626'], [160, 128, '#EA580C'], [230, 170, '#DC2626'], [300, 140, '#F59E0B'], [350, 190, '#16A34A'], [120, 210, '#F59E0B'],
  ] as const;
  return (
    <svg viewBox="0 0 420 300" className="h-full w-full" role="img" aria-label="Map of people needing help along a river">
      <defs>
        <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M28 0H0V28" fill="none" stroke="rgba(255,255,255,0.07)" />
        </pattern>
      </defs>
      <rect width="420" height="300" fill="url(#grid)" />
      <motion.path d="M-10 170 C 60 120, 120 190, 200 160 S 330 120, 430 175" stroke="#5EEAD4" strokeOpacity="0.35" strokeWidth="38" fill="none" />
      <path d="M-10 170 C 60 120, 120 190, 200 160 S 330 120, 430 175" stroke="#99F6E4" strokeOpacity="0.8" strokeWidth="3" fill="none" />
      {dots.map(([x, y, c], i) => (
        <g key={i}>
          <motion.circle cx={x} cy={y} r={8} fill={c} initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: [1, 2.8], opacity: [0.55, 0] }} transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.35 }} style={{ transformOrigin: `${x}px ${y}px` }} />
          <circle cx={x} cy={y} r={7} fill={c} stroke="white" strokeWidth={2.5} />
        </g>
      ))}
      <motion.g animate={{ x: [0, 40, 70], y: [0, -12, -2] }} transition={{ duration: 6, repeat: Infinity, repeatType: 'reverse' }}>
        <rect x={40} y={80} width={22} height={22} rx={6} fill="#2563EB" stroke="white" strokeWidth={2} />
      </motion.g>
      <rect x={330} y={60} width={36} height={22} rx={6} fill="white" stroke="#7C3AED" strokeWidth={2} />
      <text x={348} y={75} textAnchor="middle" fontSize="10" fontWeight="700" fill="#7C3AED">⌂</text>
    </svg>
  );
}

const STEPS = [
  { icon: Users, title: 'Register who needs help', body: 'Families register elderly parents, wheelchair users, pregnant women and infants — with medical needs, mobility and language.' },
  { icon: Bell, title: 'Alert, check in, escalate', body: 'When the Musi rises, everyone in the zone is asked “Are you safe?”. Anyone who stays silent is flagged automatically.' },
  { icon: HandHeart, title: 'Nearest right volunteer', body: 'Requests are ranked by urgency and matched to volunteers with the right vehicle, skills and language — then tracked to safety.' },
];

export default function Landing() {
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const stats = useApi(() => api.get<PublicStats>('/public/stats'));
  useSocketEvent('public:stats', (s) => stats.setData(s));

  const roles = [
    { icon: MapPinned, title: 'Anyone: live alerts', body: 'No sign-up. Am I in danger? Nearest shelter, instant alerts, one-tap SOS.', to: '/live', color: '#F97316' },
    { icon: Siren, title: 'I need help / register someone', body: 'Register yourself or a family member, answer alerts, press SOS.', to: '/register?role=CITIZEN', color: '#DC2626' },
    { icon: HandHeart, title: 'I want to volunteer', body: 'Offer your vehicle and skills. Get matched to people nearby.', to: '/register?role=VOLUNTEER', color: '#2563EB' },
    { icon: Radio, title: 'Control room login', body: 'Live map, priority queue, alerts and dispatch.', to: '/login?role=ADMIN', color: '#0F766E' },
  ];

  return (
    <PageTransition>
      <header className="bg-hero text-white">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo light />
          {user ? (
            <Button variant="secondary" onClick={() => navigate(homeFor(user))}>Open my dashboard</Button>
          ) : (
            <Link to="/login" className="flex min-h-[44px] items-center rounded-xl px-4 font-semibold text-white/90 hover:bg-white/10">Sign in</Link>
          )}
        </nav>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-6 sm:px-6 md:grid-cols-2 md:pb-24 md:pt-12">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-teal-100">
              <ShieldCheck className="h-4 w-4" /> Hyderabad · Musi River flood response
            </span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">
              Disaster alerts for everyone. <span className="text-accent">Rescue for those who need it most.</span>
            </h1>
            <p className="mt-4 max-w-lg text-lg text-teal-50/85">
              Anyone can check if their area is in danger, get instant alerts and find the nearest shelter, with no sign-up. Behind it, ClimateSOS finds the elderly, disabled, pregnant and medically dependent people who can't leave on their own and sends the right volunteer to them first.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="accent" icon={<MapPinned className="h-5 w-5" />} onClick={() => navigate('/live')}>Check my area now</Button>
              <Button size="lg" variant="danger" icon={<Siren className="h-5 w-5" />} onClick={() => navigate('/live')}>Get help</Button>
              <Button size="lg" variant="secondary" icon={<HandHeart className="h-5 w-5" />} onClick={() => navigate('/register?role=VOLUNTEER')}>Volunteer</Button>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.2 }} className="aspect-[7/5] rounded-3xl border border-white/10 bg-white/5 p-2 shadow-2xl backdrop-blur">
            <HeroMap />
          </motion.div>
        </div>
      </header>

      <main>
        <section className="mx-auto -mt-10 grid max-w-5xl grid-cols-2 gap-3 px-4 sm:grid-cols-4 sm:px-6" aria-label="Live statistics">
          {(
            [
              ['People registered', stats.data?.peopleRegistered, Users],
              ['Volunteers', stats.data?.volunteers, HandHeart],
              ['People helped', stats.data?.peopleHelped, HeartPulse],
              ['Shelters open', stats.data?.sheltersOpen, MapPinned],
            ] as const
          ).map(([label, value, Icon], i) => (
            <Reveal key={label} delay={i * 0.08}>
              <Card className="p-4 text-center">
                <Icon className="mx-auto h-5 w-5 text-primary" aria-hidden />
                <div className="mt-1 font-display text-3xl font-extrabold">{value === undefined ? <Skeleton className="mx-auto h-8 w-14" /> : <AnimatedNumber value={value} />}</div>
                <div className="text-sm text-muted">{label}</div>
              </Card>
            </Reveal>
          ))}
        </section>

        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <Reveal>
            <h2 className="text-center text-3xl font-extrabold">How it works</h2>
            <p className="mx-auto mt-2 max-w-xl text-center text-muted">Three steps from a flood warning to a vulnerable person safe in a shelter.</p>
          </Reveal>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.12}>
                <Card interactive className="h-full p-6">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-light text-primary"><s.icon className="h-5 w-5" aria-hidden /></span>
                    <span className="font-display text-sm font-bold text-accent">STEP {i + 1}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted">{s.body}</p>
                </Card>
              </Reveal>
            ))}
          </ol>
        </section>

        <section className="bg-surface py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <Reveal><h2 className="text-center text-3xl font-extrabold">How do you want to help?</h2></Reveal>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {roles.map((r, i) => (
                <Reveal key={r.title} delay={i * 0.1}>
                  <Card interactive onClick={() => navigate(r.to)} className="flex h-full flex-col p-6">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl text-white" style={{ background: r.color }}><r.icon className="h-7 w-7" aria-hidden /></span>
                    <h3 className="mt-4 text-xl font-bold">{r.title}</h3>
                    <p className="mt-2 flex-1 text-muted">{r.body}</p>
                    <span className="mt-4 font-semibold" style={{ color: r.color }}>Continue →</span>
                  </Card>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="py-8 text-center text-sm text-muted">ClimateSOS · Built for Problem Statement 8.2 · Map data © OpenStreetMap contributors</footer>
    </PageTransition>
  );
}
