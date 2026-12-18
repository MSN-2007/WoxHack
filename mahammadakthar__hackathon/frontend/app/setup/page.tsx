"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, Sparkles, Upload } from "lucide-react";
import { analyzeResumeAndJd, fetchPresets } from "@/lib/api";
import type { AnalyzeResponse, DemoPreset, RoundType, SessionScope } from "@/lib/types";
import { usePrepPulse } from "@/components/PrepPulseProvider";

const FALLBACK_PRESET: DemoPreset = {
  id: "priya",
  name: "Priya Sharma",
  initials: "PS",
  role_tag: "Backend Engineer Intern • B.Tech CSE",
  resume_file: "Priya_Sharma_Resume.pdf",
  resume_text: `Priya Sharma — B.Tech CSE (2027)
Skills: Python, FastAPI, React, PostgreSQL, Redis, Git
Projects:
1. QuickCart E-Commerce API: Built REST APIs with FastAPI & PostgreSQL; added caching to speed up product catalog queries.
2. Campus Notes Search: Implemented keyword search and user authentication for 1,200+ students.`,
  jd_text: `Software Engineer Intern (Backend)
Requirements:
- Strong fundamentals in Python/Node.js, REST API design, and SQL query optimization (indexing).
- Experience with caching strategies (Redis) and handling high-concurrency edge cases.
- Familiarity with Docker, CI/CD pipelines, and clear technical communication.`,
};

export default function SetupPage() {
  const router = useRouter();
  const { activeUserId, setLastSessionId, showToast } = usePrepPulse();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [presets, setPresets] = useState<DemoPreset[]>([FALLBACK_PRESET]);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeBadge, setResumeBadge] = useState<string>(FALLBACK_PRESET.resume_file);
  const [resumeText, setResumeText] = useState<string>(FALLBACK_PRESET.resume_text);
  const [jdText, setJdText] = useState<string>(FALLBACK_PRESET.jd_text);
  const [roundType, setRoundType] = useState<RoundType>("Technical");
  const [scope, setScope] = useState<SessionScope>("combined");

  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);

  useEffect(() => {
    fetchPresets()
      .then((list) => {
        if (list.length) setPresets(list);
      })
      .catch(() => {
        // Keep built-in fallback preset if backend is offline during initial render
      });
  }, []);

  const loadPresetForUser = useCallback(
    (targetId: string, presetList: DemoPreset[]) => {
      const match = presetList.find((p) => p.id === targetId) || presetList[0] || FALLBACK_PRESET;
      setResumeFile(null);
      setResumeBadge(match.resume_file);
      setResumeText(match.resume_text);
      setJdText(match.jd_text);
    },
    []
  );

  useEffect(() => {
    loadPresetForUser(activeUserId, presets);
  }, [activeUserId, presets, loadPresetForUser]);

  async function handleAnalyze() {
    if (!resumeText.trim() && !resumeFile) {
      showToast("Please upload a resume PDF or paste resume text");
      return;
    }
    if (!jdText.trim()) {
      showToast("Please paste a target Job Description");
      return;
    }

    setAnalyzing(true);
    try {
      const res = await analyzeResumeAndJd({
        userId: activeUserId,
        resumeText,
        jdText,
        roundType,
        scope,
        resumeFile,
      });
      setAnalysis(res);
      setLastSessionId(res.session_id);
      if (res.resume_text && resumeFile) {
        setResumeText(res.resume_text);
      }
      showToast(`ATS Score ${res.ats_score}% — Blueprint saved to Supabase`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to analyze resume & JD";
      showToast(msg);
    } finally {
      setAnalyzing(false);
    }
  }

  function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setResumeFile(file);
    setResumeBadge(file.name);
    if (file.name.toLowerCase().endsWith(".txt") || file.name.toLowerCase().endsWith(".md")) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") setResumeText(reader.result);
      };
      reader.readAsText(file);
    }
    showToast(`Selected ${file.name}`);
  }

  function handleOneClickPreset() {
    loadPresetForUser(activeUserId, presets);
    showToast("Loaded One-Click Demo Preset");
  }

  function handleStartInterview() {
    if (!analysis?.session_id) {
      showToast("Click Analyze Resume & JD first");
      return;
    }
    router.push(`/interview/${analysis.session_id}`);
  }

  const matched = analysis?.matched_keywords ?? ["Python", "FastAPI", "PostgreSQL", "Redis"];
  const missing = analysis?.missing_keywords ?? ["Docker", "CI/CD"];
  const atsScore = analysis?.ats_score ?? null;
  const topics = analysis?.topic_queue ?? [];
  const projects = analysis?.extracted_projects ?? [];
  const memoryFlags = analysis?.memory_flags ?? [];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full ob-pill text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-400">
            Step 01 • ATS &amp; Planner
          </span>
          <h1 className="text-2xl font-semibold text-white tracking-tight mt-2">
            Resume-to-JD Interview Planner
          </h1>
        </div>
        <button
          type="button"
          onClick={handleOneClickPreset}
          className="px-4 py-2 rounded-full text-xs font-medium text-zinc-200 ob-pill hover:bg-white/10 transition-colors shrink-0 inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          One-Click Demo Preset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Inputs */}
        <div className="lg:col-span-6 space-y-5">
          <div className="ob-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="resume-file-input"
                className="text-xs font-semibold text-zinc-200 uppercase tracking-wider"
              >
                Candidate Resume
              </label>
              <span className="text-[11px] font-mono-code text-zinc-400">{resumeBadge}</span>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              className="border border-dashed border-white/15 hover:border-white/35 rounded-xl p-3.5 text-center transition-colors cursor-pointer bg-white/[0.02]"
            >
              <input
                ref={fileInputRef}
                id="resume-file-input"
                type="file"
                accept=".pdf,.txt,.md"
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />
              <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-200 font-medium">
                <Upload className="w-3.5 h-3.5" />
                Upload PDF or TXT file
              </div>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Parsed via pypdf on FastAPI or paste resume text below
              </p>
            </div>

            <textarea
              rows={5}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              className="w-full rounded-xl bg-black border border-white/10 px-3.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-white/40 thin-scroll leading-relaxed"
              placeholder="Paste resume text..."
            />
          </div>

          <div className="ob-card rounded-2xl p-5 space-y-4">
            <label
              htmlFor="jd-text"
              className="block text-xs font-semibold text-zinc-200 uppercase tracking-wider"
            >
              Target Job Description
            </label>
            <textarea
              id="jd-text"
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              className="w-full rounded-xl bg-black border border-white/10 px-3.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-white/40 thin-scroll leading-relaxed"
              placeholder="Paste target job description..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <span className="block text-[11px] text-zinc-500 mb-1.5">Round Type</span>
                <div className="flex gap-1.5">
                  {(["Technical", "Behavioral", "Mixed"] as RoundType[]).map((rt) => (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => setRoundType(rt)}
                      className={
                        roundType === rt
                          ? "flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border bg-white text-black border-white transition-colors"
                          : "flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border bg-black text-zinc-400 border-white/10 hover:text-white transition-colors"
                      }
                    >
                      {rt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="block text-[11px] text-zinc-500 mb-1.5">Session Scope</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScope("combined")}
                    className={
                      scope === "combined"
                        ? "flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border bg-white text-black border-white transition-colors"
                        : "flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border bg-black text-zinc-400 border-white/10 hover:text-white transition-colors"
                    }
                  >
                    Combined (4)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("single")}
                    className={
                      scope === "single"
                        ? "flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border bg-white text-black border-white transition-colors"
                        : "flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border bg-black text-zinc-400 border-white/10 hover:text-white transition-colors"
                    }
                  >
                    Single Drill
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={analyzing}
              onClick={() => void handleAnalyze()}
              className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-zinc-200 text-black font-semibold text-xs sm:text-sm transition-colors disabled:opacity-60"
            >
              {analyzing ? "Analyzing Resume & JD..." : "Analyze Resume & JD"}
            </button>
          </div>
        </div>

        {/* Right: ATS Analysis Panel & Blueprint */}
        <div className="lg:col-span-6">
          <div className="ob-card rounded-2xl p-5 h-full flex flex-col justify-between gap-5">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-white">ATS Analysis &amp; Blueprint</h2>
                  <p className="text-[11px] font-mono-code text-zinc-500 mt-0.5">
                    POST /api/analyze {analysis?.target_role ? `• ${analysis.target_role}` : ""}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono-code font-semibold ob-pill text-white">
                  {atsScore !== null ? `${atsScore}% ATS Match` : "Awaiting Analysis"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-black/70 border border-white/[0.07] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Matched Keywords
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {matched.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/[0.08] text-white border border-white/15"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-black/70 border border-white/[0.07] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Missing Keywords (JD Gaps)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {missing.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/[0.03] text-zinc-400 border border-dashed border-white/20"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {memoryFlags.length > 0 && (
                <div className="rounded-xl bg-white/[0.03] border border-white/10 px-3.5 py-2.5 text-xs text-zinc-300">
                  <span className="font-mono-code text-[10px] uppercase tracking-wider text-zinc-400 block mb-1">
                    Cross-Session Supabase Memory Injected
                  </span>
                  Prior recurring gap prioritized:{" "}
                  <strong className="text-white">
                    {memoryFlags.map((m) => m.skill_or_topic).join(", ")}
                  </strong>
                </div>
              )}

              {projects.length > 0 && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Extracted Resume Projects
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {projects.map((proj) => (
                      <div
                        key={proj.name}
                        className="rounded-xl bg-black/60 border border-white/[0.07] px-3 py-2 text-xs"
                      >
                        <div className="font-medium text-white truncate">{proj.name}</div>
                        <div className="text-[10px] font-mono-code text-zinc-500 truncate mt-0.5">
                          {proj.tech.join(" • ")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Planned Topic Queue
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    {topics.length > 0
                      ? `${topics.length} Topic${topics.length > 1 ? "s" : ""} • ${roundType}`
                      : "Run analysis to generate queue"}
                  </span>
                </div>
                {topics.length > 0 ? (
                  <div className="space-y-2">
                    {topics.map((t, i) => (
                      <div
                        key={t.id}
                        className="rounded-xl border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3 bg-black/70"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono-code text-zinc-500">0{i + 1}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{t.title}</div>
                            <div className="text-[11px] text-zinc-500">{t.category}</div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-code text-zinc-400 shrink-0">
                          L{t.starting_difficulty || 2}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-zinc-500">
                    Click <strong className="text-zinc-300">Analyze Resume &amp; JD</strong> to compute
                    your ATS match score, role gaps, and adaptive topic queue.
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-zinc-500">
                {analysis?.session_id ? (
                  <>
                    Session <code className="font-mono-code text-zinc-300">{analysis.session_id.slice(0, 8)}</code> saved
                  </>
                ) : (
                  <>Analyze resume &amp; JD to generate your session</>
                )}
              </span>
              <button
                type="button"
                disabled={!analysis?.session_id}
                onClick={handleStartInterview}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black font-semibold text-xs sm:text-sm transition-colors inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Mic className="w-3.5 h-3.5" />
                Start Voice Interview
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
