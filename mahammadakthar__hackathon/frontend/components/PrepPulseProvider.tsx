"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";

export interface DemoUserOption {
  id: string;
  name: string;
  initials: string;
  roleTag: string;
}

export const DEMO_USER_OPTIONS: DemoUserOption[] = [
  { id: "priya", name: "Priya Sharma", initials: "PS", roleTag: "Backend Engineer Intern • B.Tech CSE" },
  { id: "arjun", name: "Arjun Reddy", initials: "AR", roleTag: "ML Engineer Intern • B.Tech AI & DS" },
  { id: "meera", name: "Meera Nair", initials: "MN", roleTag: "Frontend Engineer Intern • B.Tech IT" },
];

interface ToastItem {
  id: number;
  message: string;
}

interface PrepPulseContextValue {
  activeUserId: string;
  activeUserName: string;
  activeUserInitials: string;
  activeRoleTag: string;
  authEmail: string | null;
  lastSessionId: string | null;
  liveStatusLabel: string;
  setActiveDemoUser: (slug: string) => void;
  setLastSessionId: (sid: string | null) => void;
  setLiveStatusLabel: (label: string) => void;
  showToast: (message: string) => void;
  signOutAuth: () => Promise<void>;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
}

const PrepPulseContext = createContext<PrepPulseContextValue | null>(null);

export function PrepPulseProvider({ children }: { children: React.ReactNode }) {
  const [activeUserId, setActiveUserId] = useState<string>("priya");
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [lastSessionId, setLastSessionId] = useState<string | null>(null);
  const [liveStatusLabel, setLiveStatusLabel] = useState<string>("LiveKit Ready");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const showToast = useCallback((message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2400);
  }, []);

  useEffect(() => {
    const savedUser = typeof window !== "undefined" ? window.localStorage.getItem("pp_user") : null;
    const savedSession = typeof window !== "undefined" ? window.localStorage.getItem("pp_last_session") : null;
    if (savedUser) setActiveUserId(savedUser);
    if (savedSession) setLastSessionId(savedSession);

    const supabase = getSupabaseClient();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setActiveUserId(data.user.id);
        setAuthEmail(data.user.email || "Authenticated");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setActiveUserId(session.user.id);
        setAuthEmail(session.user.email || "Authenticated");
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const setActiveDemoUser = useCallback(
    (slug: string) => {
      setAuthEmail(null);
      setActiveUserId(slug);
      if (typeof window !== "undefined") {
        window.localStorage.setItem("pp_user", slug);
      }
      const found = DEMO_USER_OPTIONS.find((u) => u.id === slug);
      if (found) showToast(`Switched to ${found.name}`);
    },
    [showToast]
  );

  const updateLastSessionId = useCallback((sid: string | null) => {
    setLastSessionId(sid);
    if (typeof window !== "undefined") {
      if (sid) window.localStorage.setItem("pp_last_session", sid);
      else window.localStorage.removeItem("pp_last_session");
    }
  }, []);

  const signOutAuth = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    setAuthEmail(null);
    setActiveUserId("priya");
    showToast("Signed out to demo profile");
  }, [showToast]);

  const demoMatch = DEMO_USER_OPTIONS.find((u) => u.id === activeUserId);
  const activeUserName = authEmail ? authEmail.split("@")[0] : demoMatch?.name || "Priya Sharma";
  const activeUserInitials = authEmail
    ? activeUserName.slice(0, 2).toUpperCase()
    : demoMatch?.initials || "PS";
  const activeRoleTag = demoMatch?.roleTag || "Software Engineer Intern • Authenticated";

  return (
    <PrepPulseContext.Provider
      value={{
        activeUserId,
        activeUserName,
        activeUserInitials,
        activeRoleTag,
        authEmail,
        lastSessionId,
        liveStatusLabel,
        setActiveDemoUser,
        setLastSessionId: updateLastSessionId,
        setLiveStatusLabel,
        showToast,
        signOutAuth,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto px-4 py-2 rounded-full bg-white text-black text-xs font-semibold shadow-xl"
          >
            {t.message}
          </div>
        ))}
      </div>
    </PrepPulseContext.Provider>
  );
}

export function usePrepPulse() {
  const ctx = useContext(PrepPulseContext);
  if (!ctx) throw new Error("usePrepPulse must be used within PrepPulseProvider");
  return ctx;
}
