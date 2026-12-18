import { motion } from "framer-motion";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { AlertCircle, ArrowUpRight, Shield } from "lucide-react";
import {
  DEMO_ACTIVITY_SERIES,
  DEMO_KPIS,
  DEMO_RECENT_ALERTS,
  DEMO_RISK_DISTRIBUTION,
} from "../../data/demoData";

export default function LivePreviewSection({ onOpenDashboard }) {
  return (
    <section className="py-20 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="text-center max-w-2xl mx-auto mb-12"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#4169E1]/10 text-[#4169E1] text-xs font-semibold">
            <Shield className="w-3.5 h-3.5" /> Interactive Preview · Demo Data
          </span>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold text-[#171717]">
            Command Center for Financial Crime Teams
          </h2>
          <p className="mt-2.5 text-[#777777]">
            Explore live transaction velocity, quantum anomaly scores, and alert triage in one
            unified Liquid Glass workspace.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55 }}
          className="liquid-glass rounded-[28px] p-5 sm:p-7 space-y-6"
        >
          {/* Window Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/70">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#EF4444]/80" />
              <span className="w-3 h-3 rounded-full bg-[#F59E0B]/80" />
              <span className="w-3 h-3 rounded-full bg-[#16A36A]/80" />
              <span className="ml-2 text-xs font-semibold text-[#777777]">
                MoneyTrail Analytics Preview (Demo Dataset)
              </span>
            </div>
            <button
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4169E1] hover:underline cursor-pointer"
            >
              Launch Full Dashboard <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Transactions", value: DEMO_KPIS.totalTransactions.toLocaleString(), sub: "Last 7 days · Demo", accent: "#4169E1" },
              { label: "Suspicious Transactions", value: DEMO_KPIS.suspiciousTransactions.toLocaleString(), sub: "2.92% flagged rate", accent: "#F59E0B" },
              { label: "High-Risk Accounts", value: DEMO_KPIS.highRiskAccounts, sub: "Score ≥ 0.80", accent: "#EF4444" },
              { label: "Fraud Detection Rate", value: DEMO_KPIS.detectionRate, sub: "Hybrid Rule + SVM", accent: "#16A36A" },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl bg-white/80 border border-white p-4 shadow-sm">
                <div className="text-xs font-medium text-[#777777]">{kpi.label}</div>
                <div className="mt-1.5 text-2xl font-extrabold text-[#171717]">{kpi.value}</div>
                <div className="mt-1 text-[11px] font-semibold" style={{ color: kpi.accent }}>
                  {kpi.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Charts + Recent Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Transaction Activity */}
            <div className="lg:col-span-5 rounded-2xl bg-white/80 border border-white p-4">
              <div className="text-sm font-bold text-[#171717] mb-3">
                Transaction Activity
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={DEMO_ACTIVITY_SERIES}>
                    <defs>
                      <linearGradient id="actBlue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4169E1" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#4169E1" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#777777" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#777777" }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="total"
                      stroke="#4169E1"
                      strokeWidth={2.2}
                      fill="url(#actBlue)"
                      name="Total Txs"
                    />
                    <Area
                      type="monotone"
                      dataKey="suspicious"
                      stroke="#7955E8"
                      strokeWidth={2}
                      fill="none"
                      name="Suspicious"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Risk Distribution */}
            <div className="lg:col-span-3 rounded-2xl bg-white/80 border border-white p-4">
              <div className="text-sm font-bold text-[#171717] mb-3">
                Risk Distribution
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={DEMO_RISK_DISTRIBUTION}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="bucket" interval={0} tick={{ fontSize: 10, fill: "#777777" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#777777" }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]} name="Accounts">
                      {DEMO_RISK_DISTRIBUTION.map((entry) => (
                        <Cell key={entry.bucket} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Recent Fraud Alerts */}
            <div className="lg:col-span-4 rounded-2xl bg-white/80 border border-white p-4 flex flex-col">
              <div className="text-sm font-bold text-[#171717] mb-3">
                Recent Fraud Alerts
              </div>
              <div className="space-y-2.5 overflow-y-auto max-h-56 pr-1">
                {DEMO_RECENT_ALERTS.map((a) => (
                  <div
                    key={a.alert_id}
                    className="rounded-xl bg-[#F8F9FB] border border-slate-200/70 p-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#171717]">
                        <AlertCircle
                          className="w-3.5 h-3.5"
                          style={{ color: a.severity === "high" ? "#EF4444" : "#F59E0B" }}
                        />
                        {a.primary_account}
                      </span>
                      <span className="font-mono-code font-semibold text-[#4169E1]">
                        ${a.total_amount.toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#777777] line-clamp-2">{a.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
