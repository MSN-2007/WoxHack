import { motion } from "framer-motion";
import { ShieldCheck, Network, Atom } from "lucide-react";

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Intelligent Fraud Detection",
    description:
      "Separates genuine payroll, merchant, and family transfers from high-velocity laundering bursts with calibrated RBF SVM scoring.",
    color: "#4169E1",
  },
  {
    icon: Network,
    title: "Transaction Network Analysis",
    description:
      "Builds time-ordered directed payment graphs to trace multi-hop loops, smurfing fan-ins, and rapid mule pass-through chains.",
    color: "#16A36A",
  },
  {
    icon: Atom,
    title: "Quantum-Enhanced Intelligence",
    description:
      "Encodes behavioral graph features into 4-qubit statevector fidelity kernels and benchmarks quantum vs classical SVMs transparently.",
    color: "#7955E8",
  },
];

export default function TrustSection() {
  return (
    <section id="technology" className="py-20 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-2xl mx-auto mb-12"
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-[#7955E8]">
            Core Intelligence Architecture
          </span>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-[#171717]">
            See Beyond Transactions. Discover Hidden Connections.
          </h2>
          <p className="mt-3 text-[#777777] text-base">
            Traditional rule engines inspect single transfers in isolation. MoneyTrail fuses
            graph topology, temporal ordering, and quantum kernel geometry.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.1 }}
                className="liquid-glass-card rounded-3xl p-7"
              >
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-5"
                  style={{ backgroundColor: `${item.color}16`, color: item.color }}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#171717] mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-[#777777] leading-relaxed">{item.description}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
