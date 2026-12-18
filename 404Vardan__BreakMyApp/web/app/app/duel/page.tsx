"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Loader2, RotateCcw, Swords } from "lucide-react";
import { api, type DuelState } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { ErrorBox, Masthead } from "@/components/ui";

/** Human vs AI: people attack the demo shop from their phones while the AI attacks it here. */
export default function DuelPage() {
  const duel = useLoad(api.duelState, [], 1000);
  const [qr, setQr] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const d: DuelState | null = duel.data;

  useEffect(() => {
    if (!d?.join_url) return;
    QRCode.toDataURL(d.join_url, { margin: 1, width: 320, color: { dark: "#0a0a0a", light: "#ffd400" } }).then(setQr, () => {});
  }, [d?.join_url]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); await duel.reload(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const side = (s: "human" | "ai") => (d?.events ?? []).filter((e) => e.side === s);
  const planted = Object.entries(d?.planted ?? {});

  return (
    <div className="max-w-6xl">
      <Masthead code="Hackathon demo" title="Human vs AI"
        sub="Scan the code and try to break the demo shop on your phone. The AI attacks the same shop at the same time. Each hidden bug counts once per side.">
        <div className="flex items-center gap-2">
          <select className="field w-auto py-2.5" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} aria-label="Duel length">
            {[60, 90, 120].map((s) => <option key={s} value={s}>{s} seconds</option>)}
          </select>
          <button className="btn btn-hz px-5 py-3" disabled={busy || d?.running} onClick={() => act(() => api.duelStart(seconds))}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Swords className="size-4" />} Start duel
          </button>
          <button className="btn px-4 py-3" disabled={busy} onClick={() => act(api.duelReset)}><RotateCcw className="size-4" /> Reset</button>
        </div>
      </Masthead>

      {(error || duel.error) && <div className="mb-4"><ErrorBox message={(error ?? duel.error)!} /></div>}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <section className="panel p-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt={`QR code for ${d?.join_url}`} className="mx-auto w-full max-w-[280px]" /> : <div className="aspect-square bg-raise" />}
          <div className="code mt-3 break-all text-hz">{d?.join_url ?? "…"}</div>
          <p className="mt-2 text-[12px] text-dim">Phones must be on the same Wi-Fi or hotspot as this laptop.</p>
          <div className={`reading mt-5 text-7xl ${d?.running ? "text-hz" : "text-faint"}`}>
            {Math.ceil(d?.seconds_left ?? 0).toString().padStart(2, "0")}
          </div>
          <div className="code">{d?.running ? "seconds left" : d?.id ? "time's up" : "ready"}</div>
          {d?.mission_id && <Link className="btn mt-4 w-full" href={`/app/missions/${d.mission_id}`}>Watch the AI live</Link>}
        </section>

        <section className="panel">
          <div className="grid grid-cols-2 border-b border-line">
            {(["human", "ai"] as const).map((s) => (
              <div key={s} className="border-r border-line px-6 py-5 last:border-r-0">
                <div className="code">{s === "human" ? "Humans" : "AI"}</div>
                <div className={`reading mt-1 text-7xl ${s === "ai" ? "text-hz" : "text-ink"}`}>{String(d?.score?.[s] ?? 0).padStart(2, "0")}</div>
              </div>
            ))}
          </div>
          <ul className="divide-y divide-line">
            {planted.map(([id, title]) => {
              const h = side("human").find((e) => e.bug === id);
              const a = side("ai").find((e) => e.bug === id);
              return (
                <li key={id} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-5 py-2.5">
                  <span className={`text-[14px] ${h || a ? "" : "text-dim"}`}><span className="code mr-2 text-faint">{id}</span>{title}</span>
                  <span className={`w-32 text-right font-mono text-[11px] ${h ? "text-ink" : "text-faint"}`}>{h ? `${h.nickname} · ${h.at}s` : "—"}</span>
                  <span className={`w-20 text-right font-mono text-[11px] ${a ? "text-hz" : "text-faint"}`}>{a ? `AI · ${a.at}s` : "—"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
