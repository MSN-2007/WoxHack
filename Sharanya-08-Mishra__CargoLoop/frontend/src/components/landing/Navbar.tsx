import { useState, useEffect } from 'react';
import { Search, X, ArrowRight, Package, Truck, Building2 } from 'lucide-react';
import BrandMark from '../BrandMark';

interface NavbarProps {
  onBookCapacity: () => void;
  onTrackPackage: (code: string) => void;
  onOpenRole: (role: 'customer' | 'company' | 'transporter') => void;
}

export default function Navbar({ onBookCapacity, onTrackPackage, onOpenRole }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('EM-PKG-0042');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submitTrack = (e: React.FormEvent) => {
    e.preventDefault();
    setPaletteOpen(false);
    onTrackPackage(query.trim().toUpperCase() || 'EM-PKG-0042');
  };

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'bg-white/85 backdrop-blur-md border-b border-[#E5E7EB] py-3 shadow-sm'
            : 'bg-transparent py-5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-4">
          {/* Left: Brand */}
          <div className="flex items-center gap-2.5">
            <BrandMark dark={!scrolled} />
          </div>

          {/* Center: Pill Search Trigger with ⌘K */}
          <button
            onClick={() => setPaletteOpen(true)}
            className={`hidden md:flex items-center justify-between gap-4 px-4 py-2 rounded-full text-xs transition w-80 ${
              scrolled
                ? 'bg-[#F6F7F9] border border-[#E5E7EB] text-[#6B7280] hover:border-[#0B1B3F]/40'
                : 'bg-white/10 backdrop-blur-md border border-white/20 text-white/85 hover:bg-white/15'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF4A1C]" />
              <span>Track a shipment — tracking ID</span>
            </span>
            <kbd
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                scrolled ? 'bg-white border border-[#E5E7EB] text-[#0B1B3F]' : 'bg-white/15 text-white'
              }`}
            >
              ⌘K
            </kbd>
          </button>

          {/* Right: Links + Orange CTA */}
          <div className="flex items-center gap-6">
            <nav className="hidden sm:flex items-center gap-6 text-sm font-medium">
              <a
                href="#services"
                className={scrolled ? 'text-[#0B1B3F]/80 hover:text-[#0B1B3F]' : 'text-white/80 hover:text-white'}
              >
                Services
              </a>
              <a
                href="#routes"
                className={scrolled ? 'text-[#0B1B3F]/80 hover:text-[#0B1B3F]' : 'text-white/80 hover:text-white'}
              >
                Routes
              </a>
            </nav>

            <button
              onClick={onBookCapacity}
              className="px-4 py-2 rounded-full bg-[#FF4A1C] hover:bg-[#e53e12] text-white text-xs font-semibold transition inline-flex items-center gap-2 shadow-sm"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              Book capacity
            </button>
          </div>
        </div>
      </header>

      {/* Command Palette Modal (⌘K) */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4">
          <div className="fixed inset-0 bg-[#0B1B3F]/50 backdrop-blur-sm" onClick={() => setPaletteOpen(false)} />
          <div className="relative w-full max-w-lg bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl overflow-hidden z-10">
            <form onSubmit={submitTrack} className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E5E7EB]">
              <Search className="w-4 h-4 text-[#FF4A1C] shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter package tracking ID (e.g. EM-PKG-0042)..."
                className="flex-1 text-sm font-mono text-[#0B1B3F] focus:outline-none"
              />
              <button type="submit" className="px-3 py-1.5 rounded-full bg-[#FF4A1C] text-white text-xs font-semibold">
                Track
              </button>
              <button type="button" onClick={() => setPaletteOpen(false)} className="text-[#6B7280] hover:text-[#0B1B3F]">
                <X className="w-4 h-4" />
              </button>
            </form>

            <div className="p-3 space-y-1 text-xs">
              <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                Quick Jump Workspaces
              </div>
              {[
                { label: 'Track EM-PKG-0042 (Customer)', icon: Package, action: () => onTrackPackage('EM-PKG-0042') },
                { label: 'Company — Book Shared Capacity', icon: Building2, action: () => onOpenRole('company') },
                { label: 'Transporter — Journey Intelligence', icon: Truck, action: () => onOpenRole('transporter') },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => { setPaletteOpen(false); item.action(); }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[#F6F7F9] text-[#0B1B3F] transition"
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <item.icon className="w-4 h-4 text-[#FF4A1C]" />
                    {item.label}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#6B7280]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
