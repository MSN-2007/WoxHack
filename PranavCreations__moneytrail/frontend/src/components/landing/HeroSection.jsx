import { motion } from "framer-motion";
import { ArrowRight, Play, ShieldAlert, Sparkles, GitBranch, CheckCircle2 } from "lucide-react";

const PARTICLES = [
  { x: "14%", y: "18%", size: 6, delay: 0 },
  { x: "82%", y: "14%", size: 8, delay: 0.4 },
  { x: "72%", y: "78%", size: 5, delay: 0.9 },
  { x: "24%", y: "84%", size: 7, delay: 1.2 },
  { x: "52%", y: "10%", size: 4, delay: 0.7 },
];

export default function HeroSection({ onExplorePlatform }) {
  return (
    <section
      id="top"
      className="relative pt-32 pb-20 sm:pt-36 sm:pb-24 px-4 sm:px-6 overflow-hidden ambient-mesh"
    >
      <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Copy */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="lg:col-span-6 space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full liquid-glass text-xs font-semibold text-[#4169E1]">
            <Sparkles className="w-3.5 h-3.5 text-[#7955E8]" />
            Quantum-Enhanced Financial Crime Intelligence
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight text-[#171717] leading-[1.08]">
            Intelligence That Protects Every{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)" }}
            >
              Transaction.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#777777] leading-relaxed max-w-xl">
            Discover suspicious financial activities, uncover hidden transaction networks
            and detect money laundering patterns with quantum-enhanced intelligence.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <motion.button
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={onExplorePlatform}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-semibold text-white cursor-pointer"
              style={{
                background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)",
                boxShadow: "0 14px 28px -8px rgba(65, 105, 225, 0.55)",
              }}
            >
              Explore Platform
              <ArrowRight className="w-4 h-4" />
            </motion.button>

            <motion.a
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              href="#how-it-works"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-sm font-semibold text-[#171717] liquid-glass hover:bg-white/90 transition"
            >
              <Play className="w-3.5 h-3.5 text-[#4169E1] fill-[#4169E1]" />
              See How It Works
            </motion.a>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 max-w-md">
            <div>
              <div className="text-xl font-extrabold text-[#171717]">96.4%</div>
              <div className="text-xs text-[#777777]">Anomaly Recall</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-[#171717]">4-Qubit</div>
              <div className="text-xs text-[#777777]">Fidelity Kernel</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-[#171717]">&lt;180ms</div>
              <div className="text-xs text-[#777777]">Graph Trace</div>
            </div>
          </div>
        </motion.div>

        {/* Right 3D-inspired Liquid Glass Visualization */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="lg:col-span-6 relative"
        >
          <div
            className="relative h-[420px] sm:h-[470px] rounded-3xl liquid-glass p-4 sm:p-6 overflow-hidden lg:[transform:perspective(1000px)_rotateY(-3deg)_rotateX(2deg)]"
            style={{
              background:
                "linear-gradient(155deg, rgba(255,255,255,0.88) 0%, rgba(241,245,255,0.72) 55%, rgba(243,238,255,0.76) 100%)",
            }}
          >
            {/* Quantum particles */}
            {PARTICLES.map((p, idx) => (
              <motion.span
                key={idx}
                animate={{ y: [0, -10, 0], opacity: [0.35, 0.85, 0.35] }}
                transition={{ duration: 3.6 + idx * 0.4, repeat: Infinity, delay: p.delay }}
                className="absolute rounded-full pointer-events-none"
                style={{
                  left: p.x,
                  top: p.y,
                  width: p.size,
                  height: p.size,
                  background: idx % 2 === 0 ? "#4169E1" : "#7955E8",
                  boxShadow: `0 0 12px ${idx % 2 === 0 ? "#4169E1" : "#7955E8"}`,
                }}
              />
            ))}

            {/* Glowing SVG Network Connections */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 500 420"
              fill="none"
            >
              <defs>
                <linearGradient id="glowLine" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#4169E1" stopOpacity="0.85" />
                  <stop offset="55%" stopColor="#7955E8" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              <motion.path
                d="M95 145 C 185 85, 290 95, 365 155"
                stroke="url(#glowLine)"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                animate={{ strokeDashoffset: [0, -44] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
              />
              <motion.path
                d="M365 155 C 385 245, 295 305, 195 280"
                stroke="url(#glowLine)"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                animate={{ strokeDashoffset: [0, -44] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: "linear" }}
              />
              <motion.path
                d="M195 280 C 120 255, 95 200, 95 145"
                stroke="url(#glowLine)"
                strokeWidth="2.5"
                strokeDasharray="6 5"
                animate={{ strokeDashoffset: [0, -44] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
              />
            </svg>

            {/* Connected Account Nodes */}
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
              className="absolute left-5 top-20 liquid-glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5"
            >
              <div className="w-8 h-8 rounded-full bg-[#4169E1]/15 flex items-center justify-center text-[#4169E1]">
                <GitBranch className="w-4 h-4" />
              </div>
              <div>
                <div className="font-mono-code text-xs font-semibold text-[#171717]">ACC_0142</div>
                <div className="text-[11px] text-[#777777]">Origin Node</div>
              </div>
            </motion.div>

            <motion.div
              animate={{ y: [0, 6, 0] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
              className="absolute right-5 top-24 liquid-glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5"
            >
              <div className="w-8 h-8 rounded-full bg-[#EF4444]/15 flex items-center justify-center text-[#EF4444]">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <div className="font-mono-code text-xs font-semibold text-[#171717]">ACC_0389</div>
                <div className="text-[11px] text-[#EF4444] font-semibold">Loop Hop · 94% Risk</div>
              </div>
            </motion.div>

            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 5.1, repeat: Infinity, ease: "easeInOut" }}
              className="absolute left-1/2 -translate-x-1/2 bottom-24 sm:bottom-28 liquid-glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 whitespace-nowrap"
            >
              <div className="w-8 h-8 rounded-full bg-[#7955E8]/15 flex items-center justify-center text-[#7955E8]">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="font-mono-code text-xs font-semibold text-[#171717]">Q-Kernel SVM</div>
                <div className="text-[11px] text-[#7955E8] font-medium">4-Qubit Fidelity Map</div>
              </div>
            </motion.div>

            {/* Floating Transaction Card Top */}
            <motion.div
              initial={{ x: -12, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.25 }}
              className="absolute left-5 top-5 liquid-glass rounded-2xl px-4 py-2.5 flex items-center gap-3"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse" />
              <div className="text-xs">
                <span className="font-semibold text-[#171717]">Cyclic Layering Alert</span>
                <span className="text-[#777777] ml-2 font-mono-code">$16,480.00</span>
              </div>
            </motion.div>

            {/* Floating Quantum Analytics Card Bottom */}
            <motion.div
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="absolute inset-x-5 bottom-5 liquid-glass rounded-2xl p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#16A36A]/15 flex items-center justify-center text-[#16A36A]">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#171717]">
                    Minimum-Harm Loop Freeze Ready
                  </div>
                  <div className="text-[11px] text-[#777777]">
                    Breaks 100% of detected rings with 76.2% fewer account holds
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#4169E1]/10 text-[#4169E1]">
                LIVE SHIELD
              </span>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
