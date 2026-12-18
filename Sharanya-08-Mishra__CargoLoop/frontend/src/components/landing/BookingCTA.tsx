import { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function BookingCTA({
  onBookCapacity,
  onTrackPackage,
}: {
  onBookCapacity: () => void;
  onTrackPackage: (code: string) => void;
}) {
  const [input, setInput] = useState('EM-PKG-0042');
  const sectionRef = useRef<HTMLElement | null>(null);
  const words = LANDING_DATA.bookingCta.headline.split(' ');

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.cl-cta-word',
        { opacity: 0, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.7,
          stagger: 0.08,
          ease: 'expo.out',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 72%',
            once: true,
          },
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim().toUpperCase().startsWith('EM-')) {
      onTrackPackage(input.trim().toUpperCase());
    } else {
      onBookCapacity();
    }
  };

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[78vh] w-full overflow-hidden flex flex-col justify-between py-16 sm:py-24"
      style={{
        background: 'linear-gradient(180deg, #D9A7B0 0%, #7E5A7B 42%, #0B1B3F 100%)',
      }}
    >
      {/* Sunset Horizon Truck Silhouette Visual */}
      <img
        src="/assets/sunset-horizon.jpg"
        alt="Cargo truck silhouette on dusk horizon"
        loading="lazy"
        className="absolute inset-0 w-full h-full object-cover opacity-55 mix-blend-luminosity"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(217,167,176,0.45) 0%, rgba(126,90,123,0.4) 45%, rgba(11,27,63,0.92) 100%)',
        }}
      />

      {/* Sticky Top Pill Input */}
      <div className="relative z-20 sticky top-20 max-w-md w-full mx-auto px-4">
        <form
          onSubmit={handleSubmit}
          className="bg-white/95 backdrop-blur-md rounded-full p-1.5 pl-5 flex items-center justify-between gap-2 shadow-xl border border-white/80"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Track ID or origin → destination"
            className="w-full text-xs font-mono text-[#0B1B3F] bg-transparent focus:outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-full bg-[#FF4A1C] hover:bg-[#e53e12] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
          >
            Go <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Centered Word-by-Word Reveal Headline */}
      <div className="relative z-10 max-w-4xl mx-auto px-6 text-center space-y-6 my-auto py-16">
        <h2
          style={{ fontFamily: "'Inter Tight', sans-serif" }}
          className="text-4xl sm:text-6xl lg:text-[74px] font-light tracking-[-0.03em] text-white leading-[1.06] flex flex-wrap justify-center gap-x-4 gap-y-1"
        >
          {words.map((w, idx) => (
            <span key={idx} className="cl-cta-word inline-block">
              {w}
            </span>
          ))}
        </h2>

        <p className="text-sm sm:text-base text-white/80 max-w-xl mx-auto leading-relaxed">
          {LANDING_DATA.bookingCta.subtext}
        </p>

        <div className="pt-2">
          <button
            onClick={onBookCapacity}
            className="px-7 py-3.5 rounded-full bg-[#FF4A1C] hover:bg-[#e53e12] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg transition"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            Book return capacity <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
