import { motion } from "framer-motion";
import { Database, Share2, Atom, ShieldAlert } from "lucide-react";

const STEPS = [
  {
    num: "01",
    icon: Database,
    title: "Collect Transaction Data",
    desc: "Ingest CSV payment ledgers or live streams, normalizing sender, receiver, amount, and UTC timestamp.",
    color: "#4169E1",
  },
  {
    num: "02",
    icon: Share2,
    title: "Analyse Transaction Networks",
    desc: "Construct directed multigraphs to surface strongly connected rings, smurfing fan-ins, and pass-through hops.",
    color: "#16A36A",
  },
  {
    num: "03",
    icon: Atom,
    title: "Apply Quantum-Enhanced Classification",
    desc: "Score behavioral embeddings using Classical RBF SVM and Qiskit 4-qubit FidelityStatevectorKernel.",
    color: "#7955E8",
  },
  {
    num: "04",
    icon: ShieldAlert,
    title: "Identify Suspicious Activities",
    desc: "Generate plain-English alerts, minimum-harm loop freeze plans, and audit-ready SAR compliance reports.",
    color: "#EF4444",
  },
];

export default function HowItWorksSection() {
  return (
    <section id="how-it-works" className="py-20 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="text-center max-w-2xl mx-auto mb-14"
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-[#4169E1]">
            Workflow Pipeline
          </span>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-[#171717]">
            From Raw Ledgers to Actionable Holds
          </h2>
        </motion.div>

        <div className="relative">
          {/* Connecting line on desktop */}
          <div
            className="hidden lg:block absolute top-14 left-12 right-12 h-0.5 pointer-events-none"
            style={{
              background: "linear-gradient(90deg, #4169E1, #16A36A, #7955E8, #EF4444)",
              opacity: 0.25,
            }}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.num}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.1 }}
                  className="liquid-glass-card rounded-3xl p-6 relative"
                >
                  <div className="flex items-center justify-between mb-5">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm bg-white"
                      style={{ color: step.color, border: `1px solid ${step.color}30` }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono-code text-xs font-bold text-[#777777]">
                      STEP {step.num}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#171717] mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#777777] leading-relaxed">{step.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
