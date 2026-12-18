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
import { ArrowLeftRight, ShieldAlert, Users, Target } from "lucide-react";
import {
  DEMO_ACTIVITY_SERIES,
  DEMO_FRAUD_TRENDS,
  DEMO_KPIS,
  DEMO_RISK_DISTRIBUTION,
} from "../../data/demoData";

export default function OverviewView({
  summary,
  comparison,
  recentTransactions,
  alerts,
  onInspectAccount,
  isLiveBackend,
}) {
  const totalTxs = isLiveBackend && summary ? summary.n_transactions : DEMO_KPIS.totalTransactions;
  const suspiciousTxs =
    isLiveBackend && summary
      ? summary.alert_count
      : DEMO_KPIS.suspiciousTransactions;
  const highRiskAccts =
    isLiveBackend && summary
      ? summary.flagged_accounts_count
      : DEMO_KPIS.highRiskAccounts;
  const accuracy =
    comparison?.classical_14f?.accuracy
      ? `${(comparison.classical_14f.accuracy * 100).toFixed(1)}%`
      : DEMO_KPIS.detectionAccuracy;

  const trendSeries =
    isLiveBackend && summary?.counts_by_pattern
      ? [
          {
            week: "Active Run",
            loops: summary.counts_by_pattern.loop ?? 0,
            fanIn: summary.counts_by_pattern.fan_in ?? 0,
            passThrough: summary.counts_by_pattern.pass_through ?? 0,
          },
          ...DEMO_FRAUD_TRENDS.slice(0, 3),
        ]
      : DEMO_FRAUD_TRENDS;

  const stats = [
    {
      label: "Total Transactions",
      value: Number(totalTxs).toLocaleString(),
      sub: isLiveBackend && summary ? `${summary.dataset_name}` : "Demo Ledger (7d)",
      icon: ArrowLeftRight,
      color: "#4169E1",
    },
    {
      label: isLiveBackend ? "Flagged Alerts" : "Suspicious Transactions",
      value: Number(suspiciousTxs).toLocaleString(),
      sub: isLiveBackend && summary ? `${summary.high_severity_alerts ?? 0} high severity` : "2.92% anomaly rate",
      icon: ShieldAlert,
      color: "#F59E0B",
    },
    {
      label: "High-Risk Accounts",
      value: Number(highRiskAccts).toLocaleString(),
      sub: isLiveBackend && summary ? `${summary.ml_flagged_accounts_count} flagged by SVM` : "Score ≥ 0.80",
      icon: Users,
      color: "#EF4444",
    },
    {
      label: "Detection Accuracy",
      value: accuracy,
      sub: "Classical 14f RBF SVM (unseen seed)",
      icon: Target,
      color: "#16A36A",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.06 }}
              className="liquid-glass-card rounded-2xl p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#777777]">{s.label}</span>
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${s.color}16`, color: s.color }}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#171717]">{s.value}</div>
              <div className="mt-1 text-xs font-medium text-[#777777] truncate">{s.sub}</div>
            </motion.div>
          );
        })}
      </div>

      {/* 3 Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#171717]">Transaction Activity</h3>
            <span className="text-[11px] text-[#777777]">Demo Time Series</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={DEMO_ACTIVITY_SERIES}>
                <defs>
                  <linearGradient id="ovBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4169E1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#4169E1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#777777" }} />
                <YAxis tick={{ fontSize: 11, fill: "#777777" }} />
                <Tooltip />
                <Area type="monotone" dataKey="total" stroke="#4169E1" strokeWidth={2} fill="url(#ovBlue)" name="Total" />
                <Area type="monotone" dataKey="suspicious" stroke="#7955E8" strokeWidth={2} fill="none" name="Suspicious" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#171717]">Fraud Trends by Pattern</h3>
            <span className="text-[11px] text-[#777777]">Loops / Fan-In / Pass</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#777777" }} />
                <YAxis tick={{ fontSize: 11, fill: "#777777" }} />
                <Tooltip />
                <Bar dataKey="loops" fill="#EF4444" radius={[4, 4, 0, 0]} name="Loops" />
                <Bar dataKey="fanIn" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Fan-In" />
                <Bar dataKey="passThrough" fill="#7955E8" radius={[4, 4, 0, 0]} name="Pass-Through" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-3 liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#171717]">Risk Distribution</h3>
            <span className="text-[11px] text-[#777777]">Accounts</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={DEMO_RISK_DISTRIBUTION}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bucket" interval={0} tick={{ fontSize: 10, fill: "#777777" }} />
                <YAxis tick={{ fontSize: 11, fill: "#777777" }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Accounts">
                  {DEMO_RISK_DISTRIBUTION.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="liquid-glass rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#171717]">Recent Transactions</h3>
            <p className="text-xs text-[#777777]">
              Click any sender or receiver account to open its plain-English &ldquo;Why Flagged&rdquo; dossier.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#4169E1]">
            {alerts.length} Active Alerts
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 text-[#777777]">
                <th className="text-left py-2.5 px-3">Transaction ID</th>
                <th className="text-left py-2.5 px-3">Sender</th>
                <th className="text-left py-2.5 px-3">Receiver</th>
                <th className="text-right py-2.5 px-3">Amount</th>
                <th className="text-left py-2.5 px-3">Risk Score</th>
                <th className="text-left py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentTransactions.map((tx) => {
                const pct = Math.round(tx.riskScore * 100);
                const statusColor =
                  tx.status === "Flagged"
                    ? "bg-[#EF4444]/12 text-[#EF4444]"
                    : tx.status === "Review"
                    ? "bg-[#F59E0B]/15 text-[#D97706]"
                    : "bg-[#16A36A]/12 text-[#16A36A]";
                return (
                  <tr key={tx.tx_id} className="border-b border-slate-100 hover:bg-white/60">
                    <td className="py-3 px-3 font-mono-code font-semibold text-[#171717]">
                      {tx.tx_id}
                    </td>
                    <td className="py-3 px-3">
                      <button
                        onClick={() => onInspectAccount(tx.sender)}
                        className="font-mono-code font-semibold text-[#4169E1] hover:underline cursor-pointer"
                      >
                        {tx.sender}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        onClick={() => onInspectAccount(tx.receiver)}
                        className="font-mono-code font-semibold text-[#4169E1] hover:underline cursor-pointer"
                      >
                        {tx.receiver}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-[#171717]">
                      ${Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                pct >= 80 ? "#EF4444" : pct >= 50 ? "#F59E0B" : "#16A36A",
                            }}
                          />
                        </div>
                        <span className="font-semibold text-[#171717]">{pct}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusColor}`}>
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
