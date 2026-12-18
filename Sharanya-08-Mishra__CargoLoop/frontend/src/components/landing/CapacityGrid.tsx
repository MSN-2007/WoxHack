import { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import { LANDING_DATA } from '../../data/landingData';

gsap.registerPlugin(ScrollTrigger);

export default function CapacityGrid({ onBookSlot }: { onBookSlot: () => void }) {
  const [activeTabId, setActiveTabId] = useState(LANDING_DATA.services.tabs[0].id);
  const [filledVisible, setFilledVisible] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  const tab = LANDING_DATA.services.tabs.find((t) => t.id === activeTabId) || LANDING_DATA.services.tabs[0];

  useEffect(() => {
    const el = tabRefs.current[activeTabId];
    if (el) {
      setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
    }
  }, [activeTabId]);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setFilledVisible(tab.filledCount);
      return;
    }

    const obj = { val: 0 };
    const ctx = gsap.context(() => {
      gsap.to(obj, {
        val: tab.filledCount,
        duration: 1.1,
        ease: 'power3.out',
        onUpdate: () => setFilledVisible(Math.round(obj.val)),
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top 72%',
          once: true,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [tab.filledCount]);

  return (
    <section id="services" ref={sectionRef} className="py-24 sm:py-32 bg-white border-y border-[#E5E7EB]">
      <div className="max-w-7xl mx-auto px-6 space-y-10">
        <div className="space-y-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F6F7F9] border border-[#E5E7EB] text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B1B3F]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
            {LANDING_DATA.services.tag}
          </span>
          <h2
            style={{ fontFamily: "'Inter Tight', sans-serif" }}
            className="text-4xl sm:text-6xl font-light tracking-[-0.03em] text-[#0B1B3F]"
          >
            {LANDING_DATA.services.headline}
          </h2>
        </div>

        {/* Underline Tabs with Sliding Orange Indicator */}
        <div className="relative border-b border-[#E5E7EB] flex gap-8 overflow-x-auto">
          {LANDING_DATA.services.tabs.map((t) => (
            <button
              key={t.id}
              ref={(el) => { tabRefs.current[t.id] = el; }}
              onClick={() => {
                setActiveTabId(t.id);
                setFilledVisible(t.filledCount);
              }}
              className={`pb-3.5 text-sm font-medium whitespace-nowrap transition-colors ${
                activeTabId === t.id ? 'text-[#0B1B3F]' : 'text-[#6B7280] hover:text-[#0B1B3F]'
              }`}
            >
              {t.label}
            </button>
          ))}
          <span
            className="absolute bottom-0 h-[2px] bg-[#FF4A1C] transition-all duration-300 ease-out"
            style={{ left: indicator.left, width: indicator.width }}
          />
        </div>

        {/* Bay Plan + Side Panel Card */}
        <div className="bg-[#F6F7F9] rounded-2xl border border-[#E5E7EB] p-6 sm:p-10 grid lg:grid-cols-12 gap-10 items-center">
          {/* Left: Container Bay Plan Grid */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between text-xs font-mono text-[#6B7280] mb-5">
              <span>CONTAINER BAY PLAN · {tab.vehicle}</span>
              <span>{tab.corridor}</span>
            </div>

            <div className="grid grid-cols-8 gap-2 relative">
              {Array.from({ length: tab.totalSlots }).map((_, idx) => {
                const isYourSlot = idx === tab.highlightSlot;
                const isFilled = idx < filledVisible;
                return (
                  <div
                    key={idx}
                    className={`relative h-8 sm:h-9 rounded-md transition-all duration-300 ${
                      isYourSlot
                        ? 'bg-[#FF4A1C] ring-4 ring-[#FF4A1C]/20 scale-105 z-10'
                        : isFilled
                        ? 'bg-[#0B1B3F]/85'
                        : 'bg-[#E5E7EB]/80'
                    }`}
                  >
                    {isYourSlot && (
                      <div className="absolute -top-11 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#0B1B3F] text-white text-[11px] font-mono px-2.5 py-1 rounded-lg shadow-lg pointer-events-none">
                        Your slot · {tab.slotCode} · {tab.slotPrice}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap gap-5 text-[11px] font-mono text-[#6B7280]">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#0B1B3F]/85" /> Occupied</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#FF4A1C]" /> Your slot</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#E5E7EB]" /> Available</span>
            </div>
          </div>

          {/* Right: Booking Side Panel */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-[#6B7280]">Slots left</div>
              <div
                style={{ fontFamily: "'Inter Tight', sans-serif" }}
                className="text-6xl font-light text-[#0B1B3F] tracking-tight mt-1"
              >
                {tab.slotsLeft}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#E5E7EB] pt-5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Selected slot</span>
                <span className="font-mono font-medium text-[#0B1B3F]">{tab.slotCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">All-in rate</span>
                <span className="font-mono font-semibold text-[#FF4A1C]">{tab.slotPrice}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Corridor</span>
                <span className="text-[#0B1B3F] font-medium">{tab.corridor}</span>
              </div>
            </div>

            <p className="text-sm text-[#6B7280] leading-relaxed">{tab.note}</p>

            <button
              onClick={onBookSlot}
              className="w-full py-3.5 px-6 rounded-full bg-[#FF4A1C] hover:bg-[#e53e12] text-white text-sm font-semibold transition inline-flex items-center justify-center gap-2 shadow-sm"
            >
              Book this slot <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
