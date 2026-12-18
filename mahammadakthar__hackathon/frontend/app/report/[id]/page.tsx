"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import { fetchDashboard, fetchSession, generateReport, togglePrepTask } from "@/lib/api";
import type { PrepTask, ReportResponse, SessionDetail } from "@/lib/types";
import { usePrepPulse } from "@/components/PrepPulseProvider";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { activeUserId, activeUserName, setLastSessionId, showToast } = usePrepPulse();

  const [report, setReport] = useState<ReportResponse | null>(null);
  const [prepTasks, setPrepTasks] = useState<PrepTask[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        let targetId = params.id;
        if (!targetId || targetId === "demo") {
          const dash = await fetchDashboard(activeUserId);
          if (dash.recent_sessions.length > 0) {
            targetId = dash.recent_sessions[0].id;
            router.replace(`/report/${targetId}`);
          }
        }

        if (!targetId || targetId === "demo") {
          setLoading(false);
          return;
        }

        setLastSessionId(targetId);
        const sess: SessionDetail = await fetchSession(targetId);
        if (cancelled) return;

        if (sess.overall_score !== null && sess.overall_score !== undefined && sess.verdict) {
          setReport({
            session_id: sess.id,
            user_id: sess.user_id,
            target_role: sess.target_role,
            ats_score: sess.ats_score,
            peak_difficulty: sess.peak_difficulty,
            overall_score: sess.overall_score,
            verdict: sess.verdict,
            rubric_scores: {
              technical_depth: sess.rubric_scores.technical_depth ?? sess.overall_score,
              jd_alignment: sess.rubric_scores.jd_alignment ?? sess.overall_score,
              problem_solving: sess.rubric_scores.problem_solving ?? sess.overall_score,
              communication: sess.rubric_scores.communication ?? sess.overall_score,
              system_tradeoffs: sess.rubric_scores.system_tradeoffs ?? sess.overall_score,
            },
            critiques: sess.critiques || [],
            prep_tasks: sess.prep_tasks || [],
          });
          setPrepTasks(sess.prep_tasks || []);
        } else {
          const generated = await generateReport(targetId);
          if (cancelled) return;
          setReport(generated);
          setPrepTasks(generated.prep_tasks || []);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not load rubric report");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [params.id, activeUserId, router, setLastSessionId, showToast]);

  async function handleToggleTask(task: PrepTask) {
    const nextVal = !task.is_completed;
    setPrepTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, is_completed: nextVal } : t))
    );
    try {
      await togglePrepTask(task.id, nextVal);
    } catch {
      setPrepTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, is_completed: !nextVal } : t))
      );
      showToast("Failed to update prep task");
    }
  }

  function handleCopyJson() {
    if (!report) return;
    navigator.clipboard?.writeText(JSON.stringify(report, null, 2));
    showToast("Report JSON copied");
  }

  if (loading) {
    return (
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in-up">
        <div className="ob-card rounded-2xl h-24 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 ob-card rounded-2xl h-96 animate-pulse" />
          <div className="lg:col-span-7 ob-card rounded-2xl h-96 animate-pulse" />
        </div>
      </section>
    );
  }

  if (!report) {
    return (
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <p className="text-sm text-zinc-300">No session found for this report yet.</p>
        <Link
          href="/setup"
          className="inline-flex px-5 py-2.5 rounded-full bg-white text-black text-xs font-semibold"
        >
          Start New Interview
        </Link>
      </section>
    );
  }

  const dimensions = [
    { label: "Technical Depth", score: report.rubric_scores.technical_depth ?? 75 },
    { label: "JD Alignment", score: report.rubric_scores.jd_alignment ?? 72 },
    { label: "Problem Solving", score: report.rubric_scores.problem_solving ?? 76 },
    { label: "Communication", score: report.rubric_scores.communication ?? 80 },
    { label: "Trade-offs", score: report.rubric_scores.system_tradeoffs ?? 74 },
  ];

  const doneCount = prepTasks.filter((t) => t.is_completed).length;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in-up">
      <div className="ob-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white text-black flex flex-col items-center justify-center shrink-0">
            <span className="text-xl font-bold leading-none">{report.overall_score}</span>
            <span className="text-[10px] text-zinc-600 mt-0.5">/ 100</span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-white">
                {activeUserName} — Evaluation Report
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium ob-pill text-zinc-200">
                {report.verdict}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {report.target_role} • Peak L{report.peak_difficulty} • ATS {report.ats_score}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyJson}
            className="px-4 py-2 rounded-full text-xs font-medium ob-pill hover:bg-white/10 text-zinc-200 transition-colors"
          >
            Copy JSON
          </button>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-full text-xs font-medium ob-pill hover:bg-white/10 text-zinc-200 transition-colors"
          >
            Dashboard
          </Link>
          <Link
            href="/setup"
            className="px-4 py-2 rounded-full text-xs font-semibold bg-white hover:bg-zinc-200 text-black transition-colors"
          >
            New Interview
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 ob-card rounded-2xl p-5 flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-white">Rubric Breakdown</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={dimensions}>
                <PolarGrid stroke="rgba(255,255,255,0.12)" />
                <PolarAngleAxis
                  dataKey="label"
                  tick={{ fill: "#a1a1aa", fontSize: 11 }}
                />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  dataKey="score"
                  stroke="#ffffff"
                  strokeWidth={1.75}
                  fill="#ffffff"
                  fillOpacity={0.14}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-3 pt-3 border-t border-white/[0.06]">
            {dimensions.map((d) => (
              <div key={d.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400">{d.label}</span>
                  <span className="font-mono-code text-white">{d.score}/100</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                  <div className="h-full rounded-full bg-white" style={{ width: `${d.score}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="ob-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Question-by-Question Critiques</h2>
              <span className="text-xs text-zinc-500">
                {report.critiques.length} evaluated turn{report.critiques.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="space-y-3">
              {report.critiques.map((item, idx) => (
                <div
                  key={`${item.topic}-${idx}`}
                  className="rounded-xl border border-white/[0.08] p-3.5 space-y-2 bg-black/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{item.topic}</span>
                    <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full ob-pill text-zinc-200">
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs italic text-zinc-500 border-l-2 border-white/20 pl-2.5">
                    &quot;{item.quote}&quot;
                  </p>
                  <p className="text-xs text-zinc-300">{item.feedback}</p>
                  <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-[11px] text-zinc-300">
                    <strong className="text-white">Stronger framing:</strong> {item.stronger_framing}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ob-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Prioritized Prep Plan</h2>
              <span className="text-xs font-mono-code text-zinc-400">
                {doneCount}/{prepTasks.length}
              </span>
            </div>
            <div className="space-y-2">
              {prepTasks.map((t) => (
                <label
                  key={t.id}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl border border-white/[0.08] hover:border-white/20 bg-black/50 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={t.is_completed}
                    onChange={() => void handleToggleTask(t)}
                    className="mt-0.5 rounded border-zinc-600 bg-black text-white focus:ring-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium ${
                          t.is_completed ? "line-through text-zinc-600" : "text-white"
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
