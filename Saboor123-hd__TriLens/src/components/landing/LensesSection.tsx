import { LENSES, LENS_STYLE } from '@/constants/lenses';
import { LensIcon } from '@/components/ui/LensIcon';
import { cn } from '@/lib/utils';

export function LensesSection() {
  return (
    <section id="lenses" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-electric-400">Three perspectives</p>
        <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">One idea. Three hard questions.</h2>
        <p className="mt-3 text-ink-300">Each lens is a dedicated specialist built to challenge your assumptions from a different angle.</p>
      </div>
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {LENSES.map((lens, i) => {
          const s = LENS_STYLE[lens.id];
          return (
            <article
              key={lens.id}
              style={{ animationDelay: `${i * 90}ms` }}
              className={cn('group relative overflow-hidden rounded-xl border bg-ink-800/70 p-6 transition-all duration-300 hover:-translate-y-1 animate-fadeUp', s.border, s.glow)}
            >
              <div className={cn('mb-5 flex h-11 w-11 items-center justify-center rounded-lg border', s.bg, s.border, s.text)}>
                <LensIcon id={lens.id} className="h-5 w-5" />
              </div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-ink-400">Lens 0{i + 1}</p>
              <h3 className="mt-1 font-display text-xl font-semibold text-white">{lens.name}</h3>
              <p className={cn('mt-1 text-sm font-medium', s.text)}>{lens.question}</p>
              <p className="mt-3 text-sm leading-relaxed text-ink-300">{lens.description}</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {lens.probes.map((p) => (
                  <li key={p} className="rounded-md border border-ink-600 bg-ink-900/70 px-2 py-1 text-xs text-ink-200">{p}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
