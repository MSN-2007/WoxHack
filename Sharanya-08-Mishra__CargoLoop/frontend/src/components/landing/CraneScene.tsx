import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function CraneScene() {
  const wrapRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<SVGGElement | null>(null);
  const [activeCommit, setActiveCommit] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !wrapRef.current || !containerRef.current) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wrapRef.current,
          start: 'top top',
          end: '+=140%',
          pin: true,
          scrub: 0.8,
          onUpdate: (self) => {
            const p = self.progress;
            if (p < 0.45) setActiveCommit(0);
            else if (p < 0.72) setActiveCommit(1);
            else setActiveCommit(2);
          },
        },
      });

      tl.fromTo(
        containerRef.current,
        { y: -220 },
        { y: 12, ease: 'power3.out', duration: 1 }
      );
    }, wrapRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={wrapRef}
      className="relative min-h-screen w-full bg-[#F6F7F9] overflow-hidden flex flex-col justify-between py-20"
    >
      {/* Giant Faint Outlined Background Word */}
      <div
        style={{
          fontFamily: "'Inter Tight', sans-serif",
          WebkitTextStroke: '1px rgba(11, 27, 63, 0.09)',
          color: 'transparent',
        }}
        className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[18vw] font-light tracking-[-0.04em] leading-none"
      >
        {LANDING_DATA.whyUs.bgWord}
      </div>

      {/* Header */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-6 space-y-3">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E5E7EB] text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B1B3F]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
          {LANDING_DATA.whyUs.tag}
        </span>
        <h2
          style={{ fontFamily: "'Inter Tight', sans-serif" }}
          className="text-4xl sm:text-6xl font-light tracking-[-0.03em] text-[#0B1B3F]"
        >
          {LANDING_DATA.whyUs.headline}
        </h2>
      </div>

      {/* Scroll-Scrubbed Crane & Deep Navy Shipping Container */}
      <div className="relative z-10 flex justify-center items-center my-4 px-6">
        <svg viewBox="0 0 540 310" className="w-full max-w-[520px] h-auto" role="img" aria-label="Crane lowering CargoLoop navy shipping container">
          <g ref={containerRef}>
            {/* Crane Hoist Cables */}
            <line x1="265" y1="-220" x2="265" y2="38" stroke="#6B7280" strokeWidth="2.5" />
            <line x1="275" y1="-220" x2="275" y2="38" stroke="#6B7280" strokeWidth="2.5" />
            {/* Pulley & Hook */}
            <rect x="256" y="34" width="28" height="24" rx="12" fill="#0B1B3F" />
            <circle cx="270" cy="46" r="6" fill="#FF4A1C" />
            <path d="M270 58 V70 C270 76 262 77 262 72" fill="none" stroke="#0B1B3F" strokeWidth="3" strokeLinecap="round" />
            {/* 4 Sling Cables */}
            <line x1="268" y1="70" x2="96" y2="128" stroke="#6B7280" strokeWidth="1.6" />
            <line x1="272" y1="70" x2="444" y2="128" stroke="#6B7280" strokeWidth="1.6" />
            {/* Deep Navy Corrugated Container */}
            <rect x="92" y="126" width="356" height="148" rx="10" fill="#0B1B3F" />
            {Array.from({ length: 14 }).map((_, i) => (
              <line key={i} x1={116 + i * 24} y1="138" x2={116 + i * 24} y2="262" stroke="#162B5C" strokeWidth="3" />
            ))}
            {/* Corner Castings */}
            <rect x="92" y="126" width="14" height="14" rx="2" fill="#FF4A1C" />
            <rect x="434" y="126" width="14" height="14" rx="2" fill="#FF4A1C" />
            <rect x="92" y="260" width="14" height="14" rx="2" fill="#FF4A1C" />
            <rect x="434" y="260" width="14" height="14" rx="2" fill="#FF4A1C" />
            {/* CargoLoop Wordmark */}
            <text
              x="270"
              y="204"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="34"
              fontWeight="300"
              letterSpacing="-1"
              style={{ fontFamily: "'Inter Tight', sans-serif" }}
            >
              CargoLoop
            </text>
            <text
              x="270"
              y="228"
              textAnchor="middle"
              fill="#FF4A1C"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
              letterSpacing="2"
            >
              NO WASTED MILES · NO LOST CARGO
            </text>
          </g>
        </svg>
      </div>

      {/* Three Commitments with Progress-Tab Indicators */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-6 grid md:grid-cols-3 gap-6">
        {LANDING_DATA.whyUs.commitments.map((c, idx) => {
          const isActive = idx <= activeCommit;
          return (
            <button
              key={c.num}
              onClick={() => setActiveCommit(idx)}
              className="text-left space-y-3 group"
            >
              <div className="w-full h-[2px] bg-[#E5E7EB] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#FF4A1C] transition-all duration-500"
                  style={{ width: isActive ? '100%' : '0%' }}
                />
              </div>
              <div className="flex items-center gap-2 font-mono text-xs text-[#6B7280]">
                <span className={isActive ? 'text-[#FF4A1C] font-semibold' : ''}>{c.num}</span>
                <span className="font-sans text-base font-medium text-[#0B1B3F]">{c.title}</span>
              </div>
              <p className="text-sm text-[#6B7280] leading-relaxed">{c.desc}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
