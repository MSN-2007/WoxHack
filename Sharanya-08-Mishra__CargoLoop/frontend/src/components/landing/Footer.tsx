import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function Footer({
  onOpenRole,
}: {
  onOpenRole: (role: 'customer' | 'company' | 'transporter') => void;
}) {
  const footerRef = useRef<HTMLElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !footerRef.current || !wordmarkRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        wordmarkRef.current,
        { filter: 'blur(22px)', opacity: 0.25, y: 24 },
        {
          filter: 'blur(0px)',
          opacity: 1,
          y: 0,
          duration: 1.1,
          ease: 'expo.out',
          scrollTrigger: {
            trigger: footerRef.current,
            start: 'top 80%',
            end: 'top 35%',
            scrub: 0.6,
          },
        }
      );
    }, footerRef);

    return () => ctx.revert();
  }, []);

  return (
    <footer ref={footerRef} className="bg-[#0B1B3F] text-white pt-20 pb-12 overflow-hidden border-t border-white/10">
      <div className="max-w-7xl mx-auto px-6 space-y-16">
        {/* 4 Navigation Columns */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
          {LANDING_DATA.footer.columns.map((col) => (
            <div key={col.title} className="space-y-3">
              <div className="font-mono text-[11px] uppercase tracking-wider text-white/50">
                {col.title}
              </div>
              <ul className="space-y-2 text-white/80">
                {col.links.map((link) => (
                  <li key={link}>
                    <button
                      onClick={() =>
                        onOpenRole(
                          col.title === 'Tracking'
                            ? 'customer'
                            : col.title === 'Services'
                            ? 'company'
                            : 'transporter'
                        )
                      }
                      className="hover:text-[#FF4A1C] transition-colors text-left"
                    >
                      {link}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Massive Full-Width Blur-to-Focus Wordmark */}
        <div
          ref={wordmarkRef}
          style={{ fontFamily: "'Inter Tight', sans-serif" }}
          className="text-[16vw] sm:text-[15vw] font-light tracking-[-0.04em] leading-[0.88] text-white text-center select-none"
        >
          CargoLoop
        </div>

        {/* Bottom Line */}
        <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-white/60 font-mono">
          <span>{LANDING_DATA.brand.originLine}</span>
          <span>{LANDING_DATA.brand.tagline} · Team Techx</span>
        </div>
      </div>
    </footer>
  );
}
