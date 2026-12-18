import { ArrowRight, History } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" aria-hidden />
      <div className="absolute left-1/2 top-[-12rem] -z-10 h-[28rem] w-[46rem] -translate-x-1/2 rounded-full bg-electric-500/20 blur-[120px]" aria-hidden />
      <div className="absolute right-[-8rem] top-24 -z-10 h-72 w-72 rounded-full bg-alert-500/10 blur-[110px]" aria-hidden />

      <div className="mx-auto max-w-4xl px-4 pb-24 pt-20 text-center sm:px-6 sm:pt-28">
        <Badge className="border-electric-500/30 bg-electric-500/10 text-electric-300 animate-fadeUp">
          <span className="h-1.5 w-1.5 rounded-full bg-alert-500 animate-pulseRing" /> Multi-agent AI stress testing
        </Badge>
        <h1 className="mt-6 font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-6xl animate-fadeUp">
          Break your idea <span className="text-gradient">before the world does.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-ink-200 animate-fadeUp">
          TriLens AI examines every idea through three adversarial lenses (Security, Technical Feasibility and Market Viability) so you can find the weak points while they are still cheap to fix.
        </p>
        <p className="mt-3 text-sm italic text-ink-400">Not just fixing problems, but helping build stronger solutions.</p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <ButtonLink to="/new" size="lg" icon={<ArrowRight className="h-5 w-5" />} className="flex-row-reverse">Start a stress test</ButtonLink>
          <ButtonLink to="/history" size="lg" variant="secondary" icon={<History className="h-5 w-5" />}>Project history</ButtonLink>
        </div>
      </div>
    </section>
  );
}
