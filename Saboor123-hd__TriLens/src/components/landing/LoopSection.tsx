import { Hammer, RefreshCcw, Wrench } from 'lucide-react';

const STEPS = [
  { icon: Hammer, title: 'Break', body: 'Agents identify flaws, vulnerabilities and likely failure points in your idea.', tone: 'text-alert-400 border-alert-500/30 bg-alert-500/10' },
  { icon: Wrench, title: 'Fix', body: 'You revise the proposed solution to address what was found.', tone: 'text-electric-400 border-electric-500/30 bg-electric-500/10' },
  { icon: RefreshCcw, title: 'Retest', body: 'Agents re-evaluate and check whether the issues have been resolved.', tone: 'text-electric-300 border-electric-300/30 bg-electric-300/10' },
];

export function LoopSection() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-electric-400">The process</p>
        <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Break. Fix. Retest.</h2>
      </div>
      <ol className="mt-12 grid gap-5 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body, tone }, i) => (
          <li key={title} className="relative rounded-xl border border-ink-600/70 bg-ink-800/60 p-6">
            <span className="absolute right-5 top-4 font-mono text-4xl font-bold text-ink-700">0{i + 1}</span>
            <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-lg border ${tone}`}><Icon className="h-5 w-5" aria-hidden /></div>
            <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
            <p className="mt-2 text-sm text-ink-300">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
