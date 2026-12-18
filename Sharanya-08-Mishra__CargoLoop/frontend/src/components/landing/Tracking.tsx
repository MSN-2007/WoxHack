import { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function Tracking({ onTrackPackage }: { onTrackPackage: (code: string) => void }) {
  const [code, setCode] = useState(LANDING_DATA.tracking.sampleCode);
  const [typed, setTyped] = useState('');
  const sectionRef = useRef<HTMLElement | null>(null);
  const fullHeadline = LANDING_DATA.tracking.headline;

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTyped(fullHeadline);
      return;
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top 78%',
        once: true,
        onEnter: () => {
          let i = 0;
          const timer = setInterval(() => {
            i += 1;
            setTyped(fullHeadline.slice(0, i));
            if (i >= fullHeadline.length) clearInterval(timer);
          }, 32);
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [fullHeadline]);

  const pct = LANDING_DATA.tracking.progressPct;
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct / 100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onTrackPackage(code.trim().toUpperCase() || LANDING_DATA.tracking.sampleCode);
  };

  return (
    <section ref={sectionRef} className="py-24 sm:py-32 bg-white border-t border-[#E5E7EB]">
      <div className="max-w-7xl mx-auto px-6 space-y-12">
        <div className="max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F6F7F9] border border-[#E5E7EB] text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B1B3F]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
            {LANDING_DATA.tracking.tag}
          </span>
          <h2
            style={{ fontFamily: "'Inter Tight', sans-serif" }}
            className="text-4xl sm:text-6xl font-light tracking-[-0.03em] text-[#0B1B3F] min-h-[1.15em]"
          >
            {typed || '\u00A0'}
          </h2>
          <p className="text-[15px] text-[#6B7280]">{LANDING_DATA.tracking.subtext}</p>
        </div>

        {/* Large Rounded Visual Tracking Card */}
        <div className="relative rounded-2xl overflow-hidden border border-[#E5E7EB] shadow-lg bg-[#0B1B3F] min-h-[440px] sm:min-h-[500px] flex flex-col justify-between p-6 sm:p-8">
          <img
            src="/assets/hero-aerial.jpg"
            alt="Top-down corridor tracking view"
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3F]/90 via-[#0B1B3F]/30 to-[#0B1B3F]/50" />

          {/* Top Overlay Row */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            {/* Top-left Glass Progress Ring Chip */}
            <div className="inline-flex items-center gap-4 px-4 py-3 rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 text-white">
              <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r={radius} stroke="rgba(255,255,255,0.2)" strokeWidth="3.5" fill="none" />
                  <circle
                    cx="28"
                    cy="28"
                    r={radius}
                    stroke="#FF4A1C"
                    strokeWidth="3.5"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                  />
                </svg>
                <span className="absolute font-mono text-xs font-semibold">{pct}%</span>
              </div>
              <div className="text-xs space-y-0.5">
                <div className="font-mono font-semibold text-white">{LANDING_DATA.tracking.vehicle}</div>
                <div className="text-white/80">{LANDING_DATA.tracking.route}</div>
                <div className="font-mono text-[11px] text-[#FF4A1C]">{LANDING_DATA.tracking.eta}</div>
              </div>
            </div>

            {/* Top-right Stat */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-mono text-white self-start">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
              {LANDING_DATA.tracking.onTimeStat}
            </div>
          </div>

          {/* Bottom Pill Tracking Input */}
          <form
            onSubmit={handleSubmit}
            className="relative z-10 mt-auto max-w-md w-full bg-white/95 backdrop-blur-md rounded-full p-2 pl-5 flex items-center justify-between gap-3 shadow-xl border border-white"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <span className="text-xs font-medium text-[#6B7280] shrink-0">Tracking ID</span>
              <span className="text-[#E5E7EB]">|</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                aria-label="Tracking ID"
                className="w-full font-mono text-sm text-[#0B1B3F] bg-transparent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              aria-label="Track shipment"
              className="w-10 h-10 rounded-full bg-[#FF4A1C] hover:bg-[#e53e12] text-white flex items-center justify-center shrink-0 transition"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
