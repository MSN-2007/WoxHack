"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { isRecorded, loadBundle, onRecordedChange, setRecorded } from "@/lib/recorded";

/** Shown on every dashboard page while a recorded run is displayed instead of the live lab. */
export default function RecordedBanner() {
  const on = useSyncExternalStore(onRecordedChange, isRecorded, () => false);
  const [when, setWhen] = useState("");
  useEffect(() => {
    if (on) loadBundle().then((b) => setWhen(new Date(b.recorded_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }))).catch(() => {});
  }, [on]);
  if (!on) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 border border-hz/60 bg-hz/10 px-4 py-3 text-[14px]">
      <span className="font-bold text-hz">Recorded run</span>
      <span className="text-dim">
        The live lab isn&apos;t reachable right now, so you&apos;re seeing a real test recorded {when ? `on ${when}` : "earlier"}. Nothing here is made up.
      </span>
      <button className="btn ml-auto" onClick={() => { setRecorded(false); location.reload(); }}>Try the live lab again</button>
    </div>
  );
}
