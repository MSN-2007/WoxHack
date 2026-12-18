import { ArrowRightIcon } from './Icons'

const THREAT_BARS = [
  { label: 'Unauthenticated API Surface', pct: 66 },
  { label: 'Client & Console Exceptions', pct: 73 },
  { label: 'Validation Bypass Exposure', pct: 56 },
]

const RING_METRICS = [
  { pct: 78, title: '~3x Faster', subtitle: 'triage from idea to verified fix' },
  { pct: 94, title: 'Coverage', subtitle: 'routes, forms & APIs mapped live' },
]

const MODE_CARDS = [
  {
    id: 'qa',
    badge: '01 · Standalone',
    title: 'QA Testing Only',
    desc: 'Skip the debate. Point the headless Playwright crawler and API fuzzer straight at a live URL to map routes, capture screenshots, and retest fixes.',
    cta: 'Open QA Testing',
  },
  {
    id: 'war-room',
    badge: '02 · Standalone',
    title: 'War Room Only',
    desc: 'Stress-test an idea or architecture with Red-Teamer, Systems Architect, and Market Critic personas to generate a prioritized risk checklist.',
    cta: 'Open War Room',
  },
  {
    id: 'full',
    badge: '03 · Full Pipeline',
    title: 'QA & War Room',
    desc: 'Run the complete end-to-end loop: adversarial persona critique, automated surface discovery, break report triage, and live Hardened Score retesting.',
    cta: 'Open Full Pipeline',
    featured: true,
  },
]

function RingGauge({ pct, title, subtitle }) {
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (pct / 100) * circumference

  return (
    <div className="flex flex-col items-center rounded-md border border-zinc-200 bg-white/80 p-4 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
      <div className="relative flex h-20 w-20 items-center justify-center">
        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className="text-zinc-200 dark:text-zinc-800"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="text-red-600 dark:text-red-500"
          />
        </svg>
        <span className="absolute font-mono text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
          {pct}%
        </span>
      </div>
      <div className="mt-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
        {title}
      </div>
      <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{subtitle}</p>
    </div>
  )
}

export default function LandingPage({ onNavigate, onLaunchDemo }) {
  return (
    <div className="space-y-16 pb-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50/80 px-6 py-10 sm:px-10 sm:py-14 dark:border-zinc-800/90 dark:bg-zinc-950">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-red-600/15 blur-3xl dark:bg-red-600/20"
          aria-hidden="true"
        />
        <div className="relative grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-red-300 bg-red-50 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              <span className="h-1.5 w-1.5 rounded-full bg-red-600 dark:bg-red-500" />
              RedRoom AI · Security &amp; QA Platform
            </span>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl sm:leading-[1.08] dark:text-zinc-50">
              Adversarial War Room.
              <span className="block text-red-600 dark:text-red-500">
                Autonomous QA.
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
              Run standalone Playwright QA, convene a 3-persona adversarial War
              Room, or execute the full Break → Fix → Retest pipeline in one
              unified workspace.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('full')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                Launch QA &amp; War Room
                <ArrowRightIcon />
              </button>
              <button
                type="button"
                onClick={onLaunchDemo}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 transition hover:border-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-500 dark:hover:bg-zinc-800"
              >
                Try Security Flaws Demo
              </button>
            </div>
          </div>

          {/* Cyber Shield Emblem */}
          <div className="flex justify-center lg:col-span-5">
            <div className="relative flex h-64 w-64 items-center justify-center rounded-full border border-zinc-200 bg-white/80 shadow-inner sm:h-72 sm:w-72 dark:border-zinc-800 dark:bg-zinc-900/50">
              <div
                className="absolute inset-4 rounded-full border border-dashed border-red-500/30"
                aria-hidden="true"
              />
              <div
                className="absolute inset-10 rounded-full border border-red-500/20 bg-red-500/5"
                aria-hidden="true"
              />
              <svg
                className="relative h-28 w-28 text-red-600 drop-shadow-[0_0_24px_rgba(220,38,38,0.45)] dark:text-red-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3Z" />
                <rect x="9" y="10" width="6" height="5" rx="1" />
                <path d="M10 10V8a2 2 0 1 1 4 0v2" />
              </svg>
              <span className="absolute bottom-5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                Break → Fix → Retest
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Dedicated Modes */}
      <section className="space-y-6">
        <div className="text-center">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-red-600 dark:text-red-400">
            Choose Your Workspace
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
            Three focused modes. One platform.
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {MODE_CARDS.map((card) => (
            <div
              key={card.id}
              className={`flex flex-col justify-between rounded-md border p-6 transition ${
                card.featured
                  ? 'border-red-300 bg-red-50/40 hover:border-red-400 dark:border-red-500/40 dark:bg-red-950/15 dark:hover:border-red-500/60'
                  : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700'
              }`}
            >
              <div>
                <div className="inline-flex rounded-sm border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  {card.badge}
                </div>
                <h3 className="mt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {card.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(card.id)}
                className={`mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold transition ${
                  card.featured
                    ? 'bg-red-600 text-white hover:bg-red-500'
                    : 'border border-zinc-300 bg-white text-zinc-900 hover:border-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-zinc-500 dark:hover:bg-zinc-800'
                }`}
              >
                {card.cta}
                <ArrowRightIcon />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Threat Intelligence & Metrics Section */}
      <section className="grid items-center gap-8 rounded-lg border border-zinc-200 bg-white p-6 sm:p-8 lg:grid-cols-12 dark:border-zinc-800/90 dark:bg-zinc-950/70">
        <div className="space-y-6 lg:col-span-6">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-red-600 dark:text-red-400">
              Threat Surface Telemetry
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
              AI-powered rapid hardening.
            </h2>
          </div>

          <div className="space-y-4">
            {THREAT_BARS.map((bar) => (
              <div key={bar.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    {bar.label}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {bar.pct}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-900">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-red-700 to-red-500"
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="grid grid-cols-2 gap-4">
            {RING_METRICS.map((ring) => (
              <RingGauge key={ring.title} {...ring} />
            ))}
          </div>
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-red-600 dark:text-red-400">
              The Reality
            </p>
            <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
              Attackers probe every exposed route automatically. RedRoom AI
              finds and verifies those gaps before deployment.
            </p>
          </div>
        </div>
      </section>

      {/* Hub-and-Spoke Architecture Diagram */}
      <section className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-6 sm:p-10 dark:border-zinc-800/90 dark:bg-zinc-950">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
            Defend at speed and scale.
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Three adversarial agents feed a unified risk checklist directly into
            live browser discovery and automated retesting.
          </p>
        </div>

        <div className="mt-8 grid items-center gap-6 md:grid-cols-3">
          <div className="space-y-3">
            {['Red-Teamer Agent', 'Systems Architect', 'Market Critic'].map(
              (node) => (
                <div
                  key={node}
                  className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-4 py-2.5 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200"
                >
                  <span>{node}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                </div>
              ),
            )}
          </div>

          <div className="flex flex-col items-center justify-center py-4">
            <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-red-500/40 bg-white shadow-[0_0_32px_rgba(220,38,38,0.18)] dark:bg-zinc-900">
              <div className="text-center">
                <div className="font-mono text-xs font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                  REDROOM
                </div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-red-600 dark:text-red-400">
                  CORE
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {['Playwright Crawler', 'API Route Fuzzer', 'Live Auto-Retest'].map(
              (node) => (
                <div
                  key={node}
                  className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-4 py-2.5 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{node}</span>
                </div>
              ),
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
