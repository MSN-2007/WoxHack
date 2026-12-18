import { motion } from "framer-motion";
import { Activity, Cpu, Eye, GitMerge, AlertTriangle, CheckCircle2, Clock } from "lucide-react";

const STREAM_CARDS = [
  { id: "TX_048912", pair: "ACC_0142 → ACC_0389", amount: "$16,480.00", time: "13:18:42 UTC", status: "Flagged", color: "#EF4444" },
  { id: "TX_048909", pair: "ACC_0401 → ACC_0277", amount: "$4,420.50", time: "13:14:10 UTC", status: "Review", color: "#F59E0B" },
  { id: "TX_048899", pair: "EMP_0002 → ACC_0195", amount: "$3,150.00", time: "13:02:19 UTC", status: "Cleared", color: "#16A36A" },
];

export default function FeaturesSection() {
  return (
    <section id="features" className="py-20 px-4 sm:px-6 space-y-24">
      <div className="mx-auto max-w-6xl space-y-24">
        {/* Feature 1: Monitor Every Transaction */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-5 space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#4169E1]/10 text-[#4169E1] text-xs font-semibold">
              <Eye className="w-3.5 h-3.5" /> Real-Time Telemetry
            </div>
            <h3 className="font-display text-3xl font-extrabold text-[#171717]">
              Monitor Every Transaction
            </h3>
            <p className="text-[#777777] leading-relaxed">
              Every transfer is normalized, timestamp-ordered, and scored against historical
              account behavior in milliseconds—flagging structured smurfing without blocking
              ordinary payroll or retail commerce.
            </p>
            <ul className="space-y-2 text-sm text-[#171717]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A36A]" /> Instant schema validation &amp; UTC timeline ordering
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A36A]" /> Plain-English compliance reason on every flag
              </li>
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7 liquid-glass rounded-3xl p-6 space-y-3"
          >
            {STREAM_CARDS.map((tx, idx) => (
              <motion.div
                key={tx.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.1 }}
                className="liquid-glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: tx.color }}
                  />
                  <div>
                    <div className="font-mono-code text-xs font-bold text-[#171717]">{tx.id}</div>
                    <div className="text-xs text-[#777777]">{tx.pair}</div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-sm font-bold text-[#171717]">{tx.amount}</div>
                    <div className="flex items-center justify-end gap-1 text-[11px] text-[#777777]">
                      <Clock className="w-3 h-3" /> {tx.time}
                    </div>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ backgroundColor: `${tx.color}18`, color: tx.color }}
                  >
                    {tx.status}
                  </span>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* Feature 2: Uncover Hidden Financial Networks */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7 order-2 lg:order-1 liquid-glass rounded-3xl p-6 relative overflow-hidden"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold text-[#171717]">
                Detected 4-Hop Time-Ordered Ring
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EF4444]/10 text-[#EF4444]">
                95.8% Value Retained · 3.2h
              </span>
            </div>
            <div className="relative h-64 rounded-2xl bg-white/75 border border-white p-4">
              <svg className="w-full h-full" viewBox="0 0 520 220" fill="none">
                <path d="M90 60 L260 35" stroke="#EF4444" strokeWidth="2.5" strokeDasharray="5 4" />
                <path d="M260 35 L430 95" stroke="#EF4444" strokeWidth="2.5" strokeDasharray="5 4" />
                <path d="M430 95 L260 175" stroke="#EF4444" strokeWidth="2.5" strokeDasharray="5 4" />
                <path d="M260 175 L90 60" stroke="#EF4444" strokeWidth="2.5" strokeDasharray="5 4" />
                <path d="M90 60 L110 175" stroke="#94A3B8" strokeWidth="1.5" />
                {[
                  { x: 90, y: 60, label: "ACC_0142", tag: "Origin", col: "#EF4444" },
                  { x: 260, y: 35, label: "ACC_0389", tag: "Hop 2", col: "#4169E1" },
                  { x: 430, y: 95, label: "ACC_0511", tag: "Hop 3", col: "#7955E8" },
                  { x: 260, y: 175, label: "ACC_0094", tag: "Return", col: "#F59E0B" },
                  { x: 110, y: 175, label: "MERCH_04", tag: "Benign", col: "#16A36A" },
                ].map((n) => (
                  <g key={n.label}>
                    <circle cx={n.x} cy={n.y} r="22" fill="white" stroke={n.col} strokeWidth="2.5" />
                    <text x={n.x} y={n.y - 1} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#171717">
                      {n.label}
                    </text>
                    <text x={n.x} y={n.y + 11} textAnchor="middle" fontSize="8" fill={n.col}>
                      {n.tag}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-5 order-1 lg:order-2 space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#7955E8]/10 text-[#7955E8] text-xs font-semibold">
              <GitMerge className="w-3.5 h-3.5" /> Graph Topology
            </div>
            <h3 className="font-display text-3xl font-extrabold text-[#171717]">
              Uncover Hidden Financial Networks
            </h3>
            <p className="text-[#777777] leading-relaxed">
              Automatically isolate strongly connected components to uncover circular layering
              chains, coordinated mule relays, and minimum-harm account freeze sets that break
              100% of detected loops without freezing innocent merchants.
            </p>
          </motion.div>
        </div>

        {/* Feature 3: Detect Behavioural Anomalies */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-5 space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F59E0B]/12 text-[#D97706] text-xs font-semibold">
              <Activity className="w-3.5 h-3.5" /> Behavioral Profiling
            </div>
            <h3 className="font-display text-3xl font-extrabold text-[#171717]">
              Detect Behavioural Anomalies
            </h3>
            <p className="text-[#777777] leading-relaxed">
              Captures 14 per-account graph and temporal signals—including 12-hour burst
              concentration, rapid pass-through ratio, in/out balance symmetry, and 1-hop
              neighbor risk propagation.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            {[
              { label: "12h Fan-In Burst", val: "9 Senders", delta: "+340% vs peer baseline", color: "#EF4444" },
              { label: "Rapid Pass-Through", val: "97.2% / 19m", delta: "High mule velocity", color: "#F59E0B" },
              { label: "In/Out Symmetry", val: "0.96 Ratio", delta: "Near-zero retention", color: "#4169E1" },
              { label: "Merchant Look-Alike", val: "0.06 Risk", delta: "Cleared via dispersion", color: "#16A36A" },
            ].map((card) => (
              <div key={card.label} className="liquid-glass-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#777777]">{card.label}</span>
                  <AlertTriangle className="w-4 h-4" style={{ color: card.color }} />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#171717]">{card.val}</div>
                <div className="mt-1 text-xs font-medium" style={{ color: card.color }}>
                  {card.delta}
                </div>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Feature 4: Quantum-Powered Intelligence */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-7 order-2 lg:order-1 liquid-glass rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#7955E8]">
                  Qiskit FidelityStatevectorKernel · 4 Qubits
                </div>
                <div className="text-sm font-bold text-[#171717]">
                  ZZFeatureMap (reps=2, depth=19) vs Classical RBF SVM
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#7955E8]/12 text-[#7955E8]">
                Transparent Benchmark
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-white/80 p-3.5 border border-white">
                <div className="text-[11px] text-[#777777]">Classical 14f F1</div>
                <div className="text-xl font-extrabold text-[#4169E1]">0.9590</div>
                <div className="text-[11px] text-[#777777]">AUC 0.9965</div>
              </div>
              <div className="rounded-2xl bg-white/80 p-3.5 border border-white">
                <div className="text-[11px] text-[#777777]">Classical 4f F1</div>
                <div className="text-xl font-extrabold text-[#16A36A]">0.7456</div>
                <div className="text-[11px] text-[#777777]">400 balanced</div>
              </div>
              <div className="rounded-2xl bg-white/80 p-3.5 border border-white">
                <div className="text-[11px] text-[#777777]">Quantum 4f F1</div>
                <div className="text-xl font-extrabold text-[#7955E8]">0.6150</div>
                <div className="text-[11px] text-[#777777]">Recall 0.7092</div>
              </div>
            </div>

            <div className="text-xs text-[#777777] bg-white/65 rounded-xl p-3 border border-white">
              We report real Qiskit statevector kernel metrics honestly alongside the identical
              4-feature classical baseline—never inflating simulated quantum results.
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-5 order-1 lg:order-2 space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#4169E1]/10 text-[#4169E1] text-xs font-semibold">
              <Cpu className="w-3.5 h-3.5" /> Hybrid Quantum-Classical ML
            </div>
            <h3 className="font-display text-3xl font-extrabold text-[#171717]">
              Quantum-Powered Intelligence
            </h3>
            <p className="text-[#777777] leading-relaxed">
              Projects normalized behavioral coordinates into a 16-dimensional Hilbert space via
              entangled <span className="font-mono-code text-xs bg-slate-200/70 px-1.5 py-0.5 rounded">zz_feature_map</span>{" "}
              circuits, computing exact statevector kernel fidelities side-by-side with classical
              RBF decision boundaries.
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
