"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { usePrepPulse } from "@/components/PrepPulseProvider";

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, showToast } = usePrepPulse();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  if (!authModalOpen) return null;

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const clean = email.trim();
    if (!clean) return;
    const supabase = getSupabaseClient();
    if (!supabase) {
      showToast("Supabase Auth not configured — using Demo Profile");
      setAuthModalOpen(false);
      return;
    }

    setSending(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: clean,
        options: {
          emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/setup` : undefined,
        },
      });
      if (error) {
        showToast(error.message);
      } else {
        showToast("Magic link sent — check your inbox");
        setAuthModalOpen(false);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4">
      <div className="ob-card rounded-2xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Supabase Magic-Link Sign In</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Persist sessions &amp; candidate memory to your personal account
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 rounded-full ob-pill text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleMagicLink} className="space-y-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu"
            className="w-full rounded-xl bg-black border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
          />
          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {sending ? "Sending Link..." : "Send Magic Link"}
          </button>
        </form>

        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-zinc-500">
          <span>Judges can skip auth with Demo Profiles</span>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="text-zinc-200 hover:underline"
          >
            Continue in Demo Mode
          </button>
        </div>
      </div>
    </div>
  );
}
