import { Hero } from '@/components/landing/Hero';
import { LensesSection } from '@/components/landing/LensesSection';
import { ModesSection } from '@/components/landing/ModesSection';
import { LoopSection } from '@/components/landing/LoopSection';
import { ButtonLink } from '@/components/ui/Button';

export default function LandingPage() {
  return (
    <>
      <Hero />
      <LensesSection />
      <ModesSection />
      <LoopSection />
      <section className="mx-auto max-w-4xl px-4 pb-24 text-center sm:px-6">
        <div className="rounded-2xl border border-electric-500/30 bg-gradient-to-br from-electric-500/10 via-ink-800 to-alert-500/10 p-10">
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">Ready to find the cracks?</h2>
          <p className="mx-auto mt-2 max-w-lg text-ink-300">Submit your idea and create a saved project session in under a minute.</p>
          <ButtonLink to="/new" size="lg" className="mt-6">Start a stress test</ButtonLink>
        </div>
      </section>
    </>
  );
}
