import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, ArrowRight } from "lucide-react";
import BrandLogo from "../BrandLogo";

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Technology", href: "#technology" },
  { label: "About", href: "#about" },
];

export default function Navbar({ onOpenDashboard, onOpenLogin }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="fixed top-4 inset-x-0 z-50 px-4 sm:px-6">
      <motion.nav
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="liquid-glass-nav mx-auto max-w-6xl rounded-full px-4 sm:px-6 py-2.5 flex items-center justify-between"
      >
        <a href="#top" className="no-underline">
          <BrandLogo size={32} />
        </a>

        <div className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-[#555555] hover:text-[#171717] transition-colors"
            >
              {item.label}
            </a>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-2.5">
          <button
            onClick={onOpenLogin}
            className="px-4 py-2 text-sm font-medium text-[#171717] hover:text-[#4169E1] rounded-full hover:bg-white/60 transition cursor-pointer"
          >
            Login
          </button>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold text-white shadow-md cursor-pointer"
            style={{
              background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)",
              boxShadow: "0 8px 20px -6px rgba(65, 105, 225, 0.55)",
            }}
          >
            Get Started
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.button>
        </div>

        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-2 rounded-full text-[#171717] hover:bg-white/60 cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </motion.nav>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="md:hidden liquid-glass mx-auto max-w-6xl mt-2 rounded-2xl p-4 flex flex-col gap-3"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="text-sm font-medium text-[#171717] py-1.5 px-2 rounded-lg hover:bg-white/60"
              >
                {item.label}
              </a>
            ))}
            <div className="flex gap-2 pt-2 border-t border-slate-200/70">
              <button
                onClick={() => {
                  setMobileOpen(false);
                  onOpenLogin();
                }}
                className="flex-1 py-2 text-sm font-medium text-[#171717] rounded-xl bg-white/70 border border-slate-200 cursor-pointer"
              >
                Login
              </button>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  onOpenDashboard();
                }}
                className="flex-1 py-2 text-sm font-semibold text-white rounded-xl cursor-pointer"
                style={{ background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)" }}
              >
                Get Started
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
