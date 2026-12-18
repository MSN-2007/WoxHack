"use client";

// Extra tools on every bug: which prompt wrote it, a lasting rule for the AI, and a short reel.
import { useState } from "react";
import { Check, ClipboardCopy, Download, Film, FileSearch, Loader2, Syringe } from "lucide-react";
import { api, reelUrl, type BirthPrompt, type Bug, type Vaccine } from "@/lib/api";
import { SectionLabel } from "@/components/brand";
import { useLoad } from "@/lib/useLoad";
import { ErrorBox } from "@/components/ui";

type Open = "prompt" | "vaccine" | "reel" | null;

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  return [copied, (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1600);
  }] as const;
}

export function BugExtraButtons({ open, setOpen }: { open: Open; setOpen: (o: Open) => void }) {
  const item = (id: Exclude<Open, null>, label: string, Icon: typeof Film) => (
    <button className={`btn ${open === id ? "border-hz text-hz" : ""}`} onClick={() => setOpen(open === id ? null : id)}>
      <Icon className="size-3.5" /> {label}
    </button>
  );
  return (
    <>
      {item("prompt", "Why did my AI write this?", FileSearch)}
      {item("vaccine", "Vaccinate my AI", Syringe)}
      {item("reel", "Watch reel", Film)}
    </>
  );
}

export function BugExtraPanel({ bug, open }: { bug: Bug; open: Open }) {
  if (!open) return null;
  return (
    <div className="mt-4">
      {open === "prompt" && <BirthPromptPanel bug={bug} />}
      {open === "vaccine" && <VaccinePanel bug={bug} />}
      {open === "reel" && <ReelPanel bug={bug} />}
    </div>
  );
}


function Waiting({ text }: { text: string }) {
  return <div className="flex items-center gap-2 p-5 font-mono text-[12px] text-dim"><Loader2 className="size-3.5 animate-spin" /> {text}</div>;
}

const CONFIDENCE: Record<string, string> = {
  "Exact match": "border-fixed text-fixed",
  Likely: "border-sus text-sus",
  "Not found": "border-line2 text-dim",
};

function BirthPromptPanel({ bug }: { bug: Bug }) {
  const s = useLoad(() => api.birthPrompt(bug.uid), [bug.uid]);
  const [copied, copy] = useCopy();
  const d: BirthPrompt | null = s.data;
  return (
    <section className="panel">
      <SectionLabel n="07" right="read on your laptop only">Which prompt wrote this code</SectionLabel>
      {s.error ? <div className="p-4"><ErrorBox message={s.error} /></div> : !d ? <Waiting text="Reading your AI coding tool's history" /> : (
        <div className="grid md:grid-cols-2">
          <div className="border-line p-5 md:border-r">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`border px-1.5 py-[1px] font-mono text-[10px] tracking-[0.12em] ${CONFIDENCE[d.confidence]}`}>{d.confidence.toUpperCase()}</span>
              {d.source && <span className="code text-dim">{d.source}{d.at ? ` · ${new Date(d.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}</span>}
            </div>
            {d.prompt ? (
              <blockquote className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap border-l-4 border-hz bg-hz/[0.06] px-4 py-3 text-[15px]">&ldquo;{d.prompt}&rdquo;</blockquote>
            ) : (
              <p className="mt-3 text-dim">We couldn&apos;t find the prompt for this code in your AI tool&apos;s history or in git.</p>
            )}
            {d.code && <p className="mt-3 font-mono text-[12px] text-dim">Code written: {d.code.file}, lines {d.code.start}–{d.code.end}</p>}
          </div>
          <div className="p-5">
            {d.prompt && (
              <>
                <div className="code text-bug">What your prompt didn&apos;t say</div>
                <ul className="mt-2 space-y-1.5">
                  {d.missing.length ? d.missing.map((m) => <li key={m} className="flex gap-2"><span className="text-bug">✗</span>{m}</li>)
                    : <li className="text-dim">Your prompt covered the usual rules for this kind of bug.</li>}
                  {d.said.map((m) => <li key={m} className="flex gap-2 text-dim"><span className="text-fixed">✓</span>{m}</li>)}
                </ul>
                {d.patched && (
                  <>
                    <div className="code mt-5 text-fixed">A better prompt</div>
                    <p className="mt-2 border border-line bg-raise p-3 text-[14px]">{d.patched}</p>
                    <button className="btn mt-3" onClick={() => copy("patched", d.patched!)}>
                      {copied ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />} {copied ? "Copied" : "Copy better prompt"}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function VaccinePanel({ bug }: { bug: Bug }) {
  const s = useLoad(() => api.vaccine(bug.uid), [bug.uid]);
  const [result, setResult] = useState<Vaccine | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, copy] = useCopy();
  const v = result ?? s.data;
  return (
    <section className="panel">
      <SectionLabel n="07" right="nothing is written until you click">Vaccinate my AI</SectionLabel>
      {s.error ? <div className="p-4"><ErrorBox message={s.error} /></div> : !v ? <Waiting text="Finding your AI's instructions file" /> : (
        <div className="p-5">
          {!v.sentence ? <p className="text-dim">There&apos;s no lasting rule for this kind of bug yet.</p> : (
            <>
              <p>Add this rule to your AI&apos;s instructions? Your AI coding tool will see it in every new session.</p>
              <div className="code mt-4">File: {v.file} <span className="text-faint">({v.exists ? v.why : `will be created · ${v.why}`})</span></div>
              <pre className="mt-2 whitespace-pre-wrap border border-line bg-raise p-4 font-mono text-[12.5px]">{v.preview}</pre>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {v.already ? (
                  <span className="flex items-center gap-2 font-mono text-[12px] text-fixed"><Check className="size-3.5" />{result?.added ? `Added to ${v.file}` : "Already vaccinated"}</span>
                ) : (
                  <button className="btn btn-hz" disabled={busy} onClick={async () => {
                    setBusy(true); setError(null);
                    try { setResult(await api.applyVaccine(bug.uid)); } catch (e) { setError((e as Error).message); }
                    setBusy(false);
                  }}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : <Syringe className="size-3.5" />} Add rule</button>
                )}
                <button className="btn" onClick={() => copy("line", v.line ?? "")}>
                  {copied ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />} {copied ? "Copied" : "Copy instead"}
                </button>
              </div>
              <p className="mt-3 text-[13px] text-dim">This doesn&apos;t fix today&apos;s code (the fix prompt and Check if fixed do that). It helps your AI avoid the same mistake in new features.</p>
              {error && <div className="mt-3"><ErrorBox message={error} /></div>}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function ReelPanel({ bug }: { bug: Bug }) {
  const [format, setFormat] = useState<"16x9" | "9x16">("16x9");
  const src = reelUrl(bug, format);
  return (
    <section className="panel">
      <SectionLabel n="07" right="real frames from the proof replay">Bug reel</SectionLabel>
      <div className="flex flex-wrap items-start gap-5 p-5">
        <div className={`bg-black ${format === "16x9" ? "w-full max-w-3xl" : "w-[300px]"}`}>
          {src ? <video key={src} src={src} controls autoPlay muted playsInline className="w-full" />
            : <p className="p-4 text-dim">No reel in this recording.</p>}
        </div>
        <div className="space-y-2">
          <div className="code">Format</div>
          {(["16x9", "9x16"] as const).map((f) => (
            <button key={f} className={`btn w-full ${format === f ? "border-hz text-hz" : ""}`} onClick={() => setFormat(f)}>
              {f === "16x9" ? "Wide (GitHub, slides)" : "Tall (phones)"}
            </button>
          ))}
          {src && <a className="btn w-full" href={src} download={`${bug.bug_no}-${format}.mp4`}><Download className="size-3.5" /> Download</a>}
        </div>
      </div>
    </section>
  );
}
