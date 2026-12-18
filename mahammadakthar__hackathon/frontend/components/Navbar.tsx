"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, LogIn, LogOut } from "lucide-react";
import { DEMO_USER_OPTIONS, usePrepPulse } from "@/components/PrepPulseProvider";

export function Navbar() {
  const pathname = usePathname();
  const {
    activeUserId,
    activeUserInitials,
    authEmail,
    lastSessionId,
    liveStatusLabel,
    setActiveDemoUser,
    setAuthModalOpen,
    signOutAuth,
  } = usePrepPulse();

  const interviewHref = lastSessionId ? `/interview/${lastSessionId}` : "/interview";
  const reportHref = `/report/${lastSessionId || "demo"}`;

  const navItems = [
    { label: "Overview", href: "/", match: (p: string) => p === "/" },
    { label: "Dashboard", href: "/dashboard", match: (p: string) => p.startsWith("/dashboard") },
    { label: "Setup", href: "/setup", match: (p: string) => p.startsWith("/setup") },
    { label: "Interview", href: interviewHref, match: (p: string) => p.startsWith("/interview") },
    { label: "Report", href: reportHref, match: (p: string) => p.startsWith("/report") },
  ];

  const isConnected = liveStatusLabel.toLowerCase().includes("connected");

  return (
    <header className="sticky top-0 z-40 bg-black/85 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-5 min-w-0">
          <Link href="/" className="flex items-center gap-2 shrink-0 text-left">
            <span className="w-6 h-6 rounded-md bg-white text-black flex items-center justify-center">
              <Compass className="w-3.5 h-3.5" />
            </span>
            <span className="font-semibold text-sm tracking-tight text-white">PrepPulse</span>
          </Link>

          <nav aria-label="Main navigation" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={
                    active
                      ? "px-2.5 py-1.5 rounded-full text-xs font-medium bg-white/15 text-white transition-colors whitespace-nowrap"
                      : "px-2.5 py-1.5 rounded-full text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isConnected ? "bg-white animate-pulse" : "bg-white"
              }`}
            />
            <span>{liveStatusLabel}</span>
          </div>

          <div className="h-4 w-px bg-white/10 hidden md:block" />

          {authEmail ? (
            <div className="flex items-center gap-2 ob-pill rounded-full px-2.5 py-1">
              <span className="w-5 h-5 rounded-full bg-white text-black text-[10px] font-semibold flex items-center justify-center">
                {activeUserInitials}
              </span>
              <span className="text-xs font-medium text-zinc-200 max-w-[120px] truncate">
                {authEmail}
              </span>
              <button
                type="button"
                onClick={() => void signOutAuth()}
                className="text-zinc-400 hover:text-white"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="user-select" className="sr-only">
                Candidate profile
              </label>
              <div className="flex items-center gap-1.5 ob-pill rounded-full px-2.5 py-1">
                <span className="w-5 h-5 rounded-full bg-white/15 text-[10px] font-semibold text-white flex items-center justify-center">
                  {activeUserInitials}
                </span>
                <select
                  id="user-select"
                  value={DEMO_USER_OPTIONS.some((u) => u.id === activeUserId) ? activeUserId : "priya"}
                  onChange={(e) => setActiveDemoUser(e.target.value)}
                  className="bg-transparent text-xs font-medium text-zinc-200 focus:outline-none cursor-pointer pr-1"
                >
                  {DEMO_USER_OPTIONS.map((u) => (
                    <option key={u.id} value={u.id} className="bg-zinc-950 text-white">
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full ob-pill hover:bg-white/10 text-[11px] font-medium text-zinc-300 transition-colors"
              >
                <LogIn className="w-3 h-3" />
                Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
