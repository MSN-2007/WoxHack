import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TEST_MODES } from '@/constants/modes';
import { LensIcon } from '@/components/ui/LensIcon';
import { Card } from '@/components/ui/Card';

export function ModesSection() {
  return (
    <section id="modes" className="scroll-mt-20 border-y border-ink-700/60 bg-ink-850/50 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-alert-400">Testing modes</p>
          <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Choose how hard to push.</h2>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {TEST_MODES.map((m) => (
            <Card key={m.id} interactive className="flex flex-col p-6">
              <h3 className="font-display text-xl font-semibold text-white">{m.name}</h3>
              <p className="mt-1 text-sm text-electric-300">{m.tagline}</p>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-300">{m.description}</p>
              <div className="mt-5 flex items-center gap-2 text-ink-300" aria-label="Lenses used">
                {m.lenses.map((l) => <LensIcon key={l} id={l} className="h-4 w-4" />)}
                <span className="text-xs text-ink-400">{m.lenses.length} lens{m.lenses.length > 1 ? 'es' : ''}</span>
              </div>
              <Link to={`/new?mode=${m.id}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-electric-400 hover:text-electric-300">
                Use this mode <ArrowRight className="h-4 w-4" />
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
