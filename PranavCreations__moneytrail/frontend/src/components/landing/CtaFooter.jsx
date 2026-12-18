import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import BrandLogo from "../BrandLogo";

export default function CtaFooter({ onStartAnalysing }) {
  return (
    <>
      {/* Section 7: CTA */}
      <section className="py-20 px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="mx-auto max-w-5xl rounded-[32px] liquid-glass p-10 sm:p-14 text-center relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, rgba(255,255,255,0.88) 0%, rgba(236,242,255,0.86) 55%, rgba(240,235,255,0.88) 100%)",
          }}
        >
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-[#171717] max-w-2xl mx-auto leading-tight">
            Make Financial Systems Smarter and Safer.
          </h2>
          <p className="mt-4 text-[#777777] max-w-xl mx-auto">
            Launch the MoneyTrail investigation workbench to inspect live transaction graphs,
            compare Classical vs Quantum SVMs, and stress-test evasion defenses.
          </p>
          <div className="mt-8">
            <motion.button
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={onStartAnalysing}
              className="inline-flex items-center gap-2 px-8 py-4 rounded-full text-sm font-semibold text-white cursor-pointer"
              style={{
                background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)",
                boxShadow: "0 16px 32px -8px rgba(65, 105, 225, 0.55)",
              }}
            >
              Start Analysing
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </div>
        </motion.div>
      </section>

      {/* Section 8: Footer */}
      <footer id="about" className="border-t border-slate-200/80 bg-white/60 backdrop-blur-md py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2 max-w-sm">
            <BrandLogo size={32} showSubtitle />
            <p className="text-xs text-[#777777] leading-relaxed">
              Quantum Financial Fraud and Money Laundering Detection Platform — SYNTA[X] Club,
              School of Technology, Woxsen University, Hyderabad.
            </p>
          </div>

          <div className="flex flex-wrap gap-6 text-sm font-medium text-[#555555]">
            <a href="#about" className="hover:text-[#171717]">About</a>
            <a href="#features" className="hover:text-[#171717]">Features</a>
            <a href="#technology" className="hover:text-[#171717]">Technology</a>
            <a href="mailto:security@moneytrail.ai" className="hover:text-[#171717]">Contact</a>
          </div>
        </div>

        <div className="mx-auto max-w-6xl mt-8 pt-6 border-t border-slate-200/70 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-[#777777]">
          <span>© 2026 MoneyTrail. All rights reserved.</span>
          <span>Powered by FastAPI, NetworkX, scikit-learn, Qiskit &amp; React Flow.</span>
        </div>
      </footer>
    </>
  );
}
