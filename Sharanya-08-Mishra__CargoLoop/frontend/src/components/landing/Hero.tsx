import { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function Hero() {
  const [lineIdx, setLineIdx] = useState(0);
  const heroRef = useRef<HTMLElement | null>(null);
  const bgRef = useRef<HTMLImageElement | null>(null);
  const headlineRef = useRef<HTMLHeadingElement | null>(null);

  // Cycle headline every 3s with smooth blur/slide transition
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const interval = setInterval(() => {
      if (headlineRef.current && !reduced) {
        gsap.to(headlineRef.current, {
          opacity: 0,
          y: -16,
          filter: 'blur(8px)',
          duration: 0.45,
          ease: 'power3.in',
          onComplete: () => {
            setLineIdx((prev) => (prev + 1) % LANDING_DATA.hero.headlines.length);
            gsap.fromTo(
              headlineRef.current,
              { opacity: 0, y: 20, filter: 'blur(8px)' },
              { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.65, ease: 'expo.out' }
            );
          },
        });
      } else {
        setLineIdx((prev) => (prev + 1) % LANDING_DATA.hero.headlines.length);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Scroll parallax drift/scale on aerial background
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !heroRef.current || !bgRef.current) return;

    const ctx = gsap.context(() => {
      gsap.to(bgRef.current, {
        scale: 1.14,
        yPercent: 10,
        ease: 'none',
        scrollTrigger: {
          trigger: heroRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={heroRef}
      className="relative h-screen min-h-[640px] w-full overflow-hidden bg-[#0B1B3F] flex flex-col justify-end"
    >
      {/* Full-bleed aerial dark logistics visual */}
      <img
        ref={bgRef}
        src="/assets/hero-aerial.jpg"
        alt="Top-down aerial view of freight trucks travelling along a night highway"
        className="absolute inset-0 w-full h-full object-cover opacity-80 will-change-transform"
      />
      {/* Subtle dark navy gradient scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3F] via-[#0B1B3F]/45 to-[#0B1B3F]/40" />

      {/* Bottom Content Bar */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-6 pb-14 sm:pb-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
        <div className="max-w-4xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-mono uppercase tracking-[0.14em] text-white/85 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
            {LANDING_DATA.brand.tagline}
          </div>

          <h1
            ref={headlineRef}
            style={{ fontFamily: "'Inter Tight', sans-serif" }}
            className="text-5xl sm:text-7xl lg:text-[86px] font-light tracking-[-0.03em] text-white leading-[1.02]"
          >
            {LANDING_DATA.hero.headlines[lineIdx]}
          </h1>
        </div>

        {/* Bottom-right glass live status chip */}
        <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-medium text-white self-start lg:self-end shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF4A1C] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF4A1C]" />
          </span>
          <span>{LANDING_DATA.hero.liveChip}</span>
        </div>
      </div>
    </section>
  );
}
