import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  ShieldAlert,
  Route,
  Zap,
  MessageSquare,
  Check,
  Truck,
  Building2,
  ShoppingBag,
} from 'lucide-react';
import BrandMark from './BrandMark';
import CraneContainerHero from './CraneContainerHero';

interface LandingPageProps {
  onEnterApp: (
    role: 'customer' | 'company' | 'transporter' | 'admin' | 'business',
    initialTab?: string,
    packageCode?: string
  ) => void;
}

const STACK_DECKS = [
  {
    num: '01 / 03',
    tag: 'CAPACITY OPTIMIZATION',
    title: 'Fill empty return miles before the truck even unloads.',
    desc: 'Predict vehicle availability along Indian corridors and pool compatible shipments from multiple businesses into one truck.',
    cta: 'Open Journey Intelligence',
    role: 'transporter' as const,
    tab: 'journey',
    surface: 'bg-white border-[#E3E1D8]',
    microCard: (
      <div className="bg-[#F7F6F0] border border-[#E3E1D8] rounded-[14px] p-5 space-y-3">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="font-semibold text-[#173F35]">TRK-102 · BLR → HYD</span>
          <span className="px-2 py-0.5 rounded bg-[#EDF2E8] text-[#173F35] font-semibold">48% → 71%</span>
        </div>
        <div className="h-9 bg-white border border-[#E3E1D8] rounded-[8px] p-1 flex gap-1">
          <div className="w-[48%] bg-[#202622] rounded-[5px] text-[10px] font-mono text-white flex items-center justify-center">Base</div>
          <div className="w-[23%] bg-[#173F35] rounded-[5px] text-[10px] font-mono text-white flex items-center justify-center">Pooled</div>
          <div className="w-[15%] bg-[#D77B55] rounded-[5px] text-[10px] font-mono text-white flex items-center justify-center">Reverse</div>
        </div>
        <div className="flex justify-between text-[11px] font-mono text-[#5A635D]">
          <span>Net Profit: +₹10,613</span>
          <span className="text-[#173F35]">148 kg CO₂ avoided</span>
        </div>
      </div>
    ),
  },
  {
    num: '02 / 03',
    tag: 'INDIVIDUAL PACKAGE SECURITY',
    title: 'Stop wrong-truck loading at the bay, not after delivery.',
    desc: 'Every single package carries an ID-only QR code. Loading scans verify the assigned truck and block mismatches instantly.',
    cta: 'Test Wrong-Truck Alert',
    role: 'transporter' as const,
    tab: 'security',
    surface: 'bg-[#FAFAF7] border-[#E3E1D8]',
    microCard: (
      <div className="bg-[#FEF2F2] border border-red-200 rounded-[14px] p-5 space-y-3">
        <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#B91C1C]">
          <ShieldAlert className="w-4 h-4" /> LOADING REJECTED · EM-PKG-0042
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="bg-white p-3 rounded-[8px] border border-[#E3E1D8]">
            <div className="text-[#5A635D]">Assigned</div>
            <div className="font-mono font-bold text-[#173F35]">TRK-102 (HYD)</div>
          </div>
          <div className="bg-white p-3 rounded-[8px] border border-red-200">
            <div className="text-[#B91C1C]">Scanned</div>
            <div className="font-mono font-bold text-[#B91C1C]">TRK-108 (MAA)</div>
          </div>
        </div>
      </div>
    ),
  },
  {
    num: '03 / 03',
    tag: 'CIRCULAR REVERSE LOGISTICS',
    title: 'Give every return journey a profitable purpose.',
    desc: 'Consolidate product returns, reusable HDPE crates, pallets, and authorized recyclables onto returning trucks at 18% lower cost.',
    cta: 'Open Reverse Marketplace',
    role: 'company' as const,
    tab: 'reverse',
    surface: 'bg-white border-[#E3E1D8]',
    microCard: (
      <div className="bg-[#F7F6F0] border border-[#E3E1D8] rounded-[14px] p-5 space-y-2.5 text-xs">
        <div className="bg-white p-3 rounded-[8px] border border-[#E3E1D8] flex justify-between items-center">
          <span className="font-medium text-[#202622]">Reusable HDPE Crates · HYD → PNQ</span>
          <span className="font-mono text-[#173F35] bg-[#EDF2E8] px-2 py-0.5 rounded">TRK-309</span>
        </div>
        <div className="bg-white p-3 rounded-[8px] border border-[#E3E1D8] flex justify-between items-center">
          <span className="font-medium text-[#202622]">Medical Returns · PNQ → BOM</span>
          <span className="font-mono text-[#D77B55] bg-[#FAF0EB] px-2 py-0.5 rounded">18% Off</span>
        </div>
      </div>
    ),
  },
];

const PERSONAS = {
  customer: {
    label: 'Customer',
    icon: ShoppingBag,
    headline: 'Know exactly where your package is—down to the verified checkpoint.',
    bullets: [
      'Dedicated single-order live tracking map across India',
      '6-stage delivery timeline with QR custody verification',
      '6-digit OTP delivery sign-off and instant issue reporting',
    ],
    cta: 'Open Customer Portal',
    tab: 'customer',
  },
  company: {
    label: 'Company',
    icon: Building2,
    headline: 'Ship partial loads at shared rates without overbooking or guesswork.',
    bullets: [
      'Smart vehicle matching ranked by cost, detour, and deadline',
      'Multi-business cargo pooling with live capacity updates',
      'Integrated Reverse Logistics Marketplace for returns & crates',
    ],
    cta: 'Open Company Portal',
    tab: 'company',
  },
  transporter: {
    label: 'Transporter',
    icon: Truck,
    headline: 'Turn deadhead return miles into verified, profitable journeys.',
    bullets: [
      'Journey Intelligence Engine with diesel & handling profitability audit',
      '5-scenario Logistics Digital Twin for breakdown redistribution',
      'QR loading gate to block misrouting before departure',
    ],
    cta: 'Open Transporter Portal',
    tab: 'journey',
  },
};

const MARQUEE_ITEMS = [
  'OSRM Road Routing',
  'Open-Meteo Corridor Weather',
  'Gemini CargoPilot AI',
  'Survey of India GeoJSON',
  'QR Chain-of-Custody',
  'OTP Delivery Verification',
  'Multi-Business Pooling',
  '5-Scenario Digital Twin',
];

export default function LandingPage({ onEnterApp }: LandingPageProps) {
  const [trackInput, setTrackInput] = useState('EM-PKG-0042');
  const [persona, setPersona] = useState<'customer' | 'company' | 'transporter'>('company');

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackInput.trim().toUpperCase() || 'EM-PKG-0042';
    onEnterApp('customer', 'customer', code);
  };

  const activePersona = PERSONAS[persona];

  return (
    <div className="min-h-screen bg-[#F7F6F0] text-[#202622]">
      {/* Beat 1: Floating Glassmorphic Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#F7F6F0]/90 backdrop-blur-md border-b border-[#E3E1D8]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <BrandMark />

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#5A635D]" aria-label="Primary">
            <a href="#platform" className="hover:text-[#173F35] transition">Platform</a>
            <a href="#intelligence" className="hover:text-[#173F35] transition">AI & Engine</a>
            <a href="#workspaces" className="hover:text-[#173F35] transition">Workspaces</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => onEnterApp('customer')}
              className="hidden sm:inline-flex text-sm font-medium text-[#202622] hover:text-[#173F35] px-3 py-2 transition"
            >
              Track Order
            </button>
            <button
              onClick={() => onEnterApp('company')}
              className="cl-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
            >
              Open Dashboard <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Beat 2: PRESERVED Frictionless Hero + Crane-Drop Container */}
        <section className="max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#173F35]">
                SMARTER LOGISTICS. SAFER CARGO.
              </p>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-[#202622] leading-[1.06]">
                Every mile matters.
                <br />
                Every package counts.
              </h1>

              <p className="text-base sm:text-lg text-[#5A635D] leading-relaxed max-w-xl">
                CargoLoop connects unused vehicle capacity with businesses that need transportation,
                while keeping every individual package traceable from pickup to delivery.
              </p>

              {/* Inline Frictionless Package Tracking CTA */}
              <form
                onSubmit={handleTrackSubmit}
                className="bg-white border border-[#E3E1D8] rounded-[10px] p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-lg"
              >
                <div className="flex items-center gap-2 flex-1 px-2.5">
                  <Search className="w-4 h-4 text-[#173F35] shrink-0" />
                  <input
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                    placeholder="Enter Package ID (EM-PKG-0042)"
                    aria-label="Package tracking ID"
                    className="w-full text-sm font-mono text-[#202622] bg-transparent focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="cl-btn-primary px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  Track Package <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={() => onEnterApp('company')}
                  className="text-xs font-semibold text-[#173F35] hover:underline inline-flex items-center gap-1"
                >
                  Find a vehicle <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-[#D5D2C7]">·</span>
                <button
                  onClick={() => onEnterApp('transporter')}
                  className="text-xs font-semibold text-[#5A635D] hover:text-[#202622] inline-flex items-center gap-1"
                >
                  Transporter Control Tower <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <CraneContainerHero />
            </div>
          </div>
        </section>

        {/* Beat 3: Full-Bleed Dark Trust Interstitial */}
        <section className="bg-[#0D1412] text-[#B7C9A8]/80 border-y border-white/10 py-6">
          <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 font-mono text-xs tracking-wider uppercase">
            <span>CORRIDORS: BENGALURU · HYDERABAD · CHENNAI · PUNE · MUMBAI</span>
            <span className="text-[#D77B55]">NO WASTED MILES · NO LOST CARGO</span>
          </div>
        </section>

        {/* Beat 4: Sticky Stacking Feature Deck (1/3 to 3/3) */}
        <section id="platform" className="max-w-6xl mx-auto px-6 py-24 space-y-12">
          <div className="max-w-2xl space-y-2">
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#173F35]">
              THE CARGOLOOP ARCHITECTURE
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#202622]">
              One connected loop from dispatch to doorstep.
            </h2>
          </div>

          <div className="space-y-8">
            {STACK_DECKS.map((deck, idx) => (
              <div
                key={deck.num}
                style={{ top: `${88 + idx * 18}px` }}
                className={`lg:sticky rounded-[20px] border p-7 sm:p-10 shadow-sm grid lg:grid-cols-12 gap-8 items-center ${deck.surface}`}
              >
                <div className="lg:col-span-6 space-y-4">
                  <div className="flex items-center gap-3 font-mono text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#173F35] text-white font-semibold">
                      {deck.num}
                    </span>
                    <span className="text-[#D77B55] font-semibold tracking-wider">{deck.tag}</span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#202622] leading-tight">
                    {deck.title}
                  </h3>
                  <p className="text-sm text-[#5A635D] leading-relaxed">{deck.desc}</p>
                  <button
                    onClick={() => onEnterApp(deck.role, deck.tab)}
                    className="cl-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-1.5"
                  >
                    {deck.cta} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="lg:col-span-6">{deck.microCard}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Beat 5: Dark-Mode AI & Engineering Spotlight + Kinetic Marquee */}
        <section id="intelligence" className="cl-dark-grid text-[#F7F6F0] py-24 overflow-hidden">
          <div className="max-w-7xl mx-auto px-6 space-y-12">
            <div className="max-w-2xl space-y-3">
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-[#D77B55]">
                INTELLIGENCE & RESILIENCE
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                Engineered for real-world Indian freight corridors.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  icon: Route,
                  title: 'Journey Intelligence',
                  desc: 'Evaluates detour diesel, handling time, and cargo compatibility before recommending a stop.',
                  action: () => onEnterApp('transporter', 'journey'),
                },
                {
                  icon: Zap,
                  title: 'Logistics Digital Twin',
                  desc: 'Simulates breakdowns, highway closures, and surge demand in an isolated sandbox.',
                  action: () => onEnterApp('transporter', 'journey'),
                },
                {
                  icon: MessageSquare,
                  title: 'CargoPilot (Gemini AI)',
                  desc: 'Role-scoped logistics assistant grounded strictly in live SQLite fleet and package records.',
                  action: () => onEnterApp('company', 'company'),
                },
              ].map((card) => (
                <div
                  key={card.title}
                  onClick={card.action}
                  className="cursor-pointer group p-6 rounded-[14px] bg-white/[0.04] border border-white/10 hover:border-[#B7C9A8]/60 transition space-y-4"
                >
                  <div className="w-10 h-10 rounded-[8px] bg-[#173F35] text-[#B7C9A8] flex items-center justify-center">
                    <card.icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{card.title}</h3>
                  <p className="text-xs text-[#B7C9A8]/80 leading-relaxed">{card.desc}</p>
                  <div className="text-xs font-semibold text-[#D77B55] inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Explore <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pause-on-Hover Kinetic Marquee */}
          <div className="mt-16 border-y border-white/10 py-4 overflow-hidden">
            <div className="cl-marquee gap-10 font-mono text-xs text-[#B7C9A8]/75 uppercase tracking-wider">
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-10">
                  <span>{item}</span>
                  <span className="text-[#D77B55]">•</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Beat 6: Interactive Persona Outcome Switcher */}
        <section id="workspaces" className="max-w-5xl mx-auto px-6 py-24 space-y-8">
          <div className="text-center space-y-3">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#202622]">
              Built for every side of the journey.
            </h2>
            <div className="inline-flex rounded-full bg-white p-1 border border-[#E3E1D8]">
              {(['customer', 'company', 'transporter'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setPersona(r)}
                  className={`px-5 py-2 rounded-full text-xs font-semibold transition ${
                    persona === r ? 'bg-[#173F35] text-white' : 'text-[#5A635D] hover:text-[#202622]'
                  }`}
                >
                  {PERSONAS[r].label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E3E1D8] rounded-[20px] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="space-y-4 max-w-xl">
              <div className="w-11 h-11 rounded-[10px] bg-[#EDF2E8] text-[#173F35] flex items-center justify-center">
                <activePersona.icon className="w-5 h-5" />
              </div>
              <h3 className="font-display text-2xl font-bold text-[#202622] leading-snug">
                {activePersona.headline}
              </h3>
              <ul className="space-y-2 text-sm text-[#5A635D]">
                {activePersona.bullets.map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#173F35] shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              onClick={() => onEnterApp(persona, activePersona.tab)}
              className="cl-btn-primary px-6 py-3 text-sm inline-flex items-center gap-2 shrink-0 self-start md:self-center"
            >
              {activePersona.cta} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Beat 7: Clean Dark Footer */}
      <footer className="bg-[#0D1412] text-[#F7F6F0] border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <BrandMark dark />
            <p className="text-xs font-mono text-[#B7C9A8]/70">
              No wasted miles. No lost cargo. · Team Techx · WOXHACK 2026 (PS 3.1)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#B7C9A8]">
            <button onClick={() => onEnterApp('customer')} className="hover:text-white transition">Customer</button>
            <button onClick={() => onEnterApp('company')} className="hover:text-white transition">Company</button>
            <button onClick={() => onEnterApp('transporter')} className="hover:text-white transition">Transporter</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
