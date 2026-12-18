"use client";

import React from "react";
import Link from "next/link";
import { AudioWaveform, BarChart3, CircleDot, FileSearch, FileText, Mic } from "lucide-react";
import { HeroBackdrop } from "@/components/HeroBackdrop";
import { usePrepPulse } from "@/components/PrepPulseProvider";

export default function LandingPage() {
  const { setAuthModalOpen, authEmail } = usePrepPulse();

  return (
    <section className="pb-20 animate-fade-in-up">
      {/* Monochrome Sculptural Hero */}
      <div className="relative overflow-hidden border-b border-white/[0.06]">
        <HeroBackdrop />

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-16 text-center flex flex-col items-center">
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white leading-[1.12] max-w-2xl">
            Adaptive Mock Interviews
            <br />
            Powered By LiveKit Engine.
          </h1>
          <p className="mt-4 text-xs sm:text-sm text-zinc-400 max-w-md">
            Voice-native. Memory-aware. Built to probe real resume gaps.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/setup"
              className="px-6 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs sm:text-sm font-semibold transition-colors shadow-[0_0_30px_rgba(255,255,255,0.22)]"
            >
              Enter Interview Engine
            </Link>
            <Link
              href="/dashboard"
              className="px-5 py-2.5 rounded-full ob-pill hover:bg-white/10 text-zinc-200 text-xs sm:text-sm font-medium transition-colors"
            >
              View Dashboard
            </Link>
            {!authEmail && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-full ob-pill hover:bg-white/10 text-zinc-400 hover:text-white text-xs sm:text-sm font-medium transition-colors"
              >
                Magic-Link Sign In
              </button>
            )}
          </div>

          {/* Centered Glowing Monochrome Emblem */}
          <div className="mt-10 w-14 h-14 rounded-2xl hero-emblem flex items-center justify-center">
            <AudioWaveform className="w-6 h-6 text-white" />
          </div>

          {/* Quiet Monochrome Stack Strip */}
          <div className="mt-14 pt-6 w-full flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-medium text-zinc-500 tracking-wide">
            <span>LiveKit</span>
            <span>Deepgram STT</span>
            <span>Gemini LLM</span>
            <span>Cartesia TTS</span>
            <span>FastAPI</span>
            <span>Supabase Memory</span>
          </div>
        </div>
      </div>

      {/* Section 1: Introduction */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-16 space-y-8">
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ob-pill text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-400">
            <CircleDot className="w-3 h-3 text-zinc-300" />
            Introduction
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            What is PrepPulse ?
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-lg mx-auto">
            An autonomous voice-native interviewer that maps your resume against a target JD, adapts
            difficulty live, and scores every turn.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="ob-card rounded-2xl p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
              <FileSearch className="w-4 h-4 text-zinc-200" />
            </div>
            <div className="text-xs sm:text-sm font-medium text-zinc-200 leading-snug">
              Resume-to-JD Gap
              <br />
              Planning Engine
            </div>
          </div>
          <div className="ob-card rounded-2xl p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
              <Mic className="w-4 h-4 text-zinc-200" />
            </div>
            <div className="text-xs sm:text-sm font-medium text-zinc-200 leading-snug">
              Real-Time, Voice-Driven
              <br />
              Adaptive Probing
            </div>
          </div>
          <div className="ob-card rounded-2xl p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4 text-zinc-200" />
            </div>
            <div className="text-xs sm:text-sm font-medium text-zinc-200 leading-snug">
              Rubric-Backed Scores
              <br />
              &amp; Prep Roadmaps
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: How it Works */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-20 space-y-8">
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ob-pill text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-400">
            Upload • Plan • Probe • Evaluate
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            How it Works
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Click any stage to jump straight into the live interactive screen.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/setup"
            className="ob-card rounded-2xl p-5 text-left flex flex-col justify-between min-h-[260px] hover:border-white/25 transition-colors group"
          >
            <div>
              <h3 className="text-sm font-semibold text-white">1. Resume &amp; JD</h3>
              <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                Extract projects, matched skills, and missing role gaps into a 4-topic queue.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-center">
              <div className="w-24 h-24 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0.02)_65%,transparent_100%)] flex items-center justify-center border border-white/10 group-hover:scale-105 transition-transform">
                <FileText className="w-5 h-5 text-white" />
              </div>
            </div>
          </Link>

          <Link
            href="/setup"
            className="ob-card rounded-2xl p-5 text-left flex flex-col justify-between min-h-[260px] hover:border-white/25 transition-colors"
          >
            <div>
              <h3 className="text-sm font-semibold text-white">2. Topic Queue</h3>
              <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                Runs one combined interview, moving cleanly through each planned topic.
              </p>
            </div>
            <div className="mt-5 space-y-1.5 text-[11px]">
              <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-zinc-300">
                01 • Backend Caching
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.09] border border-white/15 text-white font-medium">
                02 • SQL Indexing
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-zinc-400">
                03 • Docker &amp; CI/CD
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.05] text-zinc-500">
                04 • Behavioral
              </div>
            </div>
          </Link>

          <Link
            href="/dashboard"
            className="ob-card rounded-2xl p-5 text-left flex flex-col justify-between min-h-[260px] hover:border-white/25 transition-colors"
          >
            <div>
              <h3 className="text-sm font-semibold text-white">3. Adaptive Memory</h3>
              <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                Secret Check flags vague claims, scales difficulty, and syncs Judge Mode.
              </p>
            </div>
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-center gap-1 h-10">
                <span className="w-1 h-4 rounded-full bg-white/40" />
                <span className="w-1 h-8 rounded-full bg-white/80" />
                <span className="w-1 h-10 rounded-full bg-white" />
                <span className="w-1 h-6 rounded-full bg-white/70" />
                <span className="w-1 h-4 rounded-full bg-white/40" />
              </div>
              <div className="px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/10 text-[10px] text-zinc-400 flex items-center justify-between">
                <span>Speak or type reply...</span>
                <span className="w-4 h-4 rounded-full bg-white/15 flex items-center justify-center text-white">
                  ↑
                </span>
              </div>
            </div>
          </Link>

          <Link
            href="/report/demo"
            className="ob-card rounded-2xl p-5 text-left flex flex-col justify-between min-h-[260px] hover:border-white/25 transition-colors"
          >
            <div>
              <h3 className="text-sm font-semibold text-white">4. Judge &amp; Report</h3>
              <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                Inspect live RPC memory packets and export rubric-backed prep plans.
              </p>
            </div>
            <div className="mt-5 rounded-xl bg-black/90 border border-white/10 p-3 font-mono-code text-[10px] text-zinc-400 leading-relaxed">
              <div>{"{"}</div>
              <div className="pl-2">
                &quot;action&quot;: <span className="text-white">&quot;PROBE&quot;</span>,
              </div>
              <div className="pl-2">
                &quot;level&quot;: <span className="text-white">3</span>,
              </div>
              <div className="pl-2">
                &quot;score&quot;: <span className="text-white">78</span>
              </div>
              <div>{"}"}</div>
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}
