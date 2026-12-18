"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchDashboard, togglePrepTask } from "@/lib/api";
import type { DashboardResponse, PrepTask } from "@/lib/types";
import { usePrepPulse } from "@/components/PrepPulseProvider";

export default function DashboardPage() {
  const { activeUserId, activeRoleTag, showToast } = usePrepPulse();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchDashboard(activeUserId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : "Failed to load dashboard");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeUserId, showToast]);

  async function handleTogglePrep(task: PrepTask) {
    if (!data) return;
    const nextVal = !task.is_completed;
    setData({
      ...data,
      prep_tasks: data.prep_tasks.map((t) =>
        t.id === task.id ? { ...t, is_completed: nextVal } : t
      ),
    });
    try {
      await togglePrepTask(task.id, nextVal);
    } catch {
      setData({
        ...data,
        prep_tasks: data.prep_tasks.map((t) =>
          t.id === task.id ? { ...t, is_completed: !nextVal } : t
        ),
      });
      showToast("Failed to sync prep task");
    }
  }

  if (loading && !data) {
    return (
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in-up">
        <div className="space-y-2.5">
          <div className="h-5 w-44 rounded-full bg-white/[0.06] animate-pulse" />
          <div className="h-8 w-56 rounded-xl bg-white/[0.08] animate-pulse" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="ob-card rounded-2xl h-24 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 ob-card rounded-2xl h-72 animate-pulse" />
          <div className="lg:col-span-5 ob-card rounded-2xl h-72 animate-pulse" />
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <p className="text-sm text-zinc-400">Backend API unavailable. Start FastAPI on port 8000.</p>
        <Link
          href="/setup"
          className="inline-flex px-5 py-2.5 rounded-full bg-white text-black text-xs font-semibold"
        >
          Go to Setup
        </Link>
      </section>
    );
  }

  const latestReportId = data.recent_sessions[0]?.id || "demo";
  const doneCount = data.prep_tasks.filter((t) => t.is_completed).length;
  const deltaSign = data.kpis.score_delta >= 0 ? "+" : "";

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-7 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full ob-pill text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-400">
            {activeRoleTag} • {data.storage_mode === "supabase" ? "Supabase Live" : "Local Store"}
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mt-2">
            {data.profile.full_name}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href={`/report/${latestReportId}`}
            className="px-4 py-2 rounded-full text-xs font-medium text-zinc-200 ob-pill hover:bg-white/10 transition-colors"
          >
            Latest Report
          </Link>
          <Link
            href="/setup"
            className="px-4 py-2 rounded-full text-xs font-semibold text-black bg-white hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Interview
          </Link>
        </div>
      </div>

      {/* 4 Monochrome KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ob-card rounded-2xl p-4">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">Readiness Score</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white tracking-tight">
              {data.kpis.readiness_score}
            </span>
            <span className="text-xs font-mono-code text-zinc-300">
              {deltaSign}
              {data.kpis.score_delta} pts
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Weighted rubric average</p>
        </div>

        <div className="ob-card rounded-2xl p-4">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">Sessions</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white tracking-tight">
              {data.kpis.completed_sessions}
            </span>
            <span className="text-xs text-zinc-500">completed</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Last active {data.kpis.last_active}</p>
        </div>

        <div className="ob-card rounded-2xl p-4">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">Peak Difficulty</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white tracking-tight">
              L{data.kpis.peak_difficulty}
            </span>
            <span className="text-xs text-zinc-500">/ 5</span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1">Adaptive ceiling reached</p>
        </div>

        <div className="ob-card rounded-2xl p-4">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">Top Focus Gap</span>
          <div className="mt-2">
            <span className="text-base font-semibold text-white block truncate">
              {data.kpis.top_recurring_gap}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1.5">Flagged across recent JDs</p>
        </div>
      </div>

      {/* Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="ob-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Score Progression</h2>
                <p className="text-xs text-zinc-500">Performance across mock sessions</p>
              </div>
              <span className="text-[11px] font-mono-code text-zinc-500">0 – 100</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.score_progression}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ffffff" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#ffffff" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[40, 100]}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0a0a0c",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#ffffff",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#ffffff"
                    strokeWidth={2}
                    fill="url(#scoreFill)"
                    dot={{ r: 3.5, fill: "#ffffff", stroke: "#000000", strokeWidth: 1.5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="ob-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Recent Sessions</h2>
              <span className="text-xs font-mono-code text-zinc-500">
                {data.recent_sessions.length} recorded
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                    <th className="py-2.5 px-5">Target Role</th>
                    <th className="py-2.5 px-3">ATS</th>
                    <th className="py-2.5 px-3">Round</th>
                    <th className="py-2.5 px-3">Peak</th>
                    <th className="py-2.5 px-3">Score</th>
                    <th className="py-2.5 px-5 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {data.recent_sessions.map((h) => (
                    <tr key={h.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-white">{h.target_role}</div>
                        <div className="text-[11px] text-zinc-500">{h.date}</div>
                      </td>
                      <td className="py-3 px-3 font-mono-code text-zinc-400">{h.ats_score}%</td>
                      <td className="py-3 px-3 text-zinc-400">{h.round_type}</td>
                      <td className="py-3 px-3 font-mono-code text-zinc-300">
                        L{h.peak_difficulty}
                      </td>
                      <td className="py-3 px-3 font-semibold text-white">{h.overall_score}</td>
                      <td className="py-3 px-5 text-right">
                        <Link
                          href={`/report/${h.id}`}
                          className="text-xs font-medium text-zinc-300 hover:text-white underline underline-offset-4"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="ob-card rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Skill Readiness</h2>
              <p className="text-xs text-zinc-500">Synced from Supabase candidate_memory</p>
            </div>
            <div className="space-y-3.5">
              {data.skill_readiness.map((sk) => (
                <div key={sk.skill_or_topic} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300 font-medium">{sk.skill_or_topic}</span>
                    <span className="font-mono-code text-zinc-500">{sk.mastery_score}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        sk.mastery_score < 60 ? "bg-zinc-500" : "bg-white"
                      }`}
                      style={{ width: `${sk.mastery_score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ob-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Active Prep Plan</h2>
                <p className="text-xs text-zinc-500">Prioritized from recent role gaps</p>
              </div>
              <span className="text-xs font-mono-code text-zinc-400">
                {doneCount}/{data.prep_tasks.length}
              </span>
            </div>
            <div className="space-y-2">
              {data.prep_tasks.map((t) => (
                <label
                  key={t.id}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl border border-white/[0.07] hover:border-white/20 bg-black/50 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={t.is_completed}
                    onChange={() => void handleTogglePrep(t)}
                    className="mt-0.5 rounded border-zinc-600 bg-black text-white focus:ring-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium ${
                          t.is_completed ? "line-through text-zinc-600" : "text-zinc-100"
                        }`}
                      >
                        {t.title}
                      </span>
                      <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-300 shrink-0">
                        {t.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{t.description}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
