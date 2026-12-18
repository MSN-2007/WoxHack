import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function RoutesTable({ onSelectRoute }: { onSelectRoute: () => void }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [typedHeadline, setTypedHeadline] = useState('');
  const fullHeadline = LANDING_DATA.routes.headline;

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTypedHeadline(fullHeadline);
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
            setTypedHeadline(fullHeadline.slice(0, i));
            if (i >= fullHeadline.length) clearInterval(timer);
          }, 28);
        },
      });

      gsap.fromTo(
        '.cl-route-row',
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.7,
          stagger: 0.09,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '.cl-routes-list',
            start: 'top 82%',
            once: true,
          },
        }
      );

      gsap.fromTo(
        '.cl-transit-dot',
        { left: '0%' },
        {
          left: (_idx, el) => `${el.getAttribute('data-pct') || 50}%`,
          duration: 1.1,
          stagger: 0.1,
          ease: 'expo.out',
          scrollTrigger: {
            trigger: '.cl-routes-list',
            start: 'top 80%',
            once: true,
          },
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, [fullHeadline]);

  return (
    <section id="routes" ref={sectionRef} className="py-24 sm:py-32 bg-[#F6F7F9]">
      <div className="max-w-7xl mx-auto px-6 space-y-12">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E5E7EB] text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B1B3F]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
            {LANDING_DATA.routes.tag}
          </span>
          <h2
            style={{ fontFamily: "'Inter Tight', sans-serif" }}
            className="text-4xl sm:text-6xl font-light tracking-[-0.03em] text-[#0B1B3F] min-h-[1.15em]"
          >
            {typedHeadline || '\u00A0'}
          </h2>
          <p className="text-[15px] text-[#6B7280] max-w-xl">{LANDING_DATA.routes.subtext}</p>
        </div>

        <div className="cl-routes-list bg-white rounded-2xl border border-[#E5E7EB] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7EB] text-[11px] font-mono uppercase tracking-wider text-[#6B7280]">
                <tr>
                  <th className="py-4 px-6 font-medium">Route</th>
                  <th className="py-4 px-6 font-medium">Frequency</th>
                  <th className="py-4 px-6 font-medium w-56">Transit Time</th>
                  <th className="py-4 px-6 font-medium">Next Departure</th>
                  <th className="py-4 px-6 font-medium text-right">Space Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {LANDING_DATA.routes.rows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={onSelectRoute}
                    className="cl-route-row group cursor-pointer hover:bg-[#F6F7F9] transition-colors"
                  >
                    <td className="py-5 px-6 font-medium text-[#0B1B3F] whitespace-nowrap">
                      <span className="inline-flex items-center gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C] opacity-0 group-hover:opacity-100 transition-opacity" />
                        {r.route}
                      </span>
                    </td>
                    <td className="py-5 px-6 text-[#6B7280] whitespace-nowrap">{r.frequency}</td>
                    <td className="py-5 px-6">
                      <div className="flex items-center gap-3">
                        <div className="relative flex-1 h-[2px] bg-[#E5E7EB] rounded-full">
                          <span
                            data-pct={r.transitPct}
                            className="cl-transit-dot absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#FF4A1C] shadow-sm"
                            style={{ left: `${r.transitPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-[#6B7280] w-12 text-right">{r.transitLabel}</span>
                      </div>
                    </td>
                    <td className="py-5 px-6 text-[#6B7280] whitespace-nowrap">{r.nextDeparture}</td>
                    <td
                      className={`py-5 px-6 text-right font-mono text-xs font-semibold whitespace-nowrap ${
                        r.lowSpace ? 'text-[#FF4A1C]' : 'text-[#0B1B3F]'
                      }`}
                    >
                      {r.spaceLeft}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
