"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { api, DEMO_URL, type ProjectRisk } from "@/lib/api";
import { CrashMark, SectionLabel } from "@/components/brand";
import { ErrorBox, Masthead, PERSONAS } from "@/components/ui";
import { byPlace, moduleHref } from "@/content/modules";

const TESTS = [
  { id: "full", code: "A", label: "Everything", blurb: "Every page and form it can find" },
  { id: "checkout", code: "B", label: "Checkout", blurb: "Placing an order and paying" },
  { id: "cart", code: "C", label: "Cart", blurb: "Quantities, coupons and prices" },
  { id: "signup", code: "D", label: "Sign-up", blurb: "Creating an account" },
];
const DUMMIES = ["hacker", "impatient", "grandparent", "api"] as const;
const LAB_IDS: Record<string, string> = { "device-lab": "device", "network-lab": "network", "accessibility-lab": "accessibility",
  "performance-lab": "speed", "security-lab": "security" };

export default function TestSetup() {
  const router = useRouter();
  const [url, setUrl] = useState(DEMO_URL);
  const [test, setTest] = useState("full");
  const [personas, setPersonas] = useState<string[]>([...DUMMIES]);
  const [owner, setOwner] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [budget, setBudget] = useState({ max_pages: 30, max_actions: 400, max_seconds: 300 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extras, setExtras] = useState<string[]>(["promise-checker", "device-lab", "network-lab", "accessibility-lab", "performance-lab", "security-lab"]);
  const [folder, setFolder] = useState("");
  const [project, setProject] = useState<ProjectRisk | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [login, setLogin] = useState({ url: "/login", username: "", password: "" });

  async function connect() {
    setConnecting(true); setProjectError(null); setProject(null);
    try {
      const p = await api.connectProject(folder.trim());
      setProject(await api.promptRisk(p.id));
    } catch (e) { setProjectError(e instanceof Error ? e.message : String(e)); }
    setConnecting(false);
  }

  const toggle = (p: string) => setPersonas((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]));
  const ready = owner && personas.length > 0 && !!url && !busy;

  async function breakIt() {
    setBusy(true);
    setError(null);
    try {
      const chosen = extras.includes("promise-checker") ? [...personas, "promise"] : personas;
      const labs = extras.filter((x) => x.endsWith("-lab")).map((x) => LAB_IDS[x]).filter(Boolean);
      const { id } = await api.start({ target_url: url.trim(), mission_type: test, personas: chosen, owner_confirmed: owner, budget,
        project_id: project?.id ?? null, labs,
        login: login.username.trim() && login.password ? { ...login, username: login.username.trim() } : null });
      router.push(`/app/missions/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="max-w-5xl">
      <Masthead code="New crash test" title="Test my app"
        sub="Paste your app's link. AI testers will explore it and try to break it. A problem only counts as a bug if it breaks twice." />

      <section className="panel">
        <SectionLabel n="01">Your app&apos;s link</SectionLabel>
        <div className="p-5">
          <div className="flex items-stretch">
            <span className="grid place-items-center border border-r-0 border-line2 bg-raise px-3"><CrashMark size={18} /></span>
            <input className="field flex-1 py-3.5 text-base" value={url} onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-app.example" aria-label="App URL" />
            <button className="btn border-l-0" onClick={() => setUrl(DEMO_URL)}>Use demo shop</button>
            <button className="btn border-l-0" title="DemoCampus: a MyCamu-style student portal (demo, not affiliated)" onClick={() => setUrl(DEMO_URL.replace(/\/$/, "") + "/campus/")}>Use demo campus</button>
          </div>
          <button onClick={() => setOwner(!owner)} className="mt-4 flex items-center gap-3 text-left">
            <span className={`grid size-5 place-items-center border ${owner ? "border-hz bg-hz text-black" : "border-line2"}`}>{owner && <Check className="size-3.5" strokeWidth={3} />}</span>
            <span>I own this app or have permission to test it <span className="code ml-1 text-faint">needed</span></span>
          </button>
        </div>
      </section>

      <section className="panel mt-5">
        <SectionLabel n="02">What to test</SectionLabel>
        <div className="grid grid-cols-2 md:grid-cols-4">
          {TESTS.map((t) => {
            const on = test === t.id;
            return (
              <button key={t.id} onClick={() => setTest(t.id)}
                className={`relative border-r border-line p-5 text-left transition-colors last:border-r-0 ${on ? "bg-hz text-black" : "hover:bg-raise"}`}>
                <div className={`font-mono text-[11px] tracking-widest ${on ? "text-black/70" : "text-dim"}`}>TEST {t.code}</div>
                <div className="mt-2 font-display text-3xl font-extrabold uppercase leading-none">{t.label}</div>
                <div className={`mt-2 text-[13px] ${on ? "text-black/75" : "text-dim"}`}>{t.blurb}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel mt-5">
        <SectionLabel n="03" right={`${personas.length} of 4 picked`}>AI testers</SectionLabel>
        <div className="grid md:grid-cols-2">
          {DUMMIES.map((p, i) => {
            const d = PERSONAS[p];
            const on = personas.includes(p);
            return (
              <button key={p} onClick={() => toggle(p)}
                className={`flex items-center gap-4 border-line p-4 text-left transition-colors hover:bg-raise ${i % 2 === 0 ? "md:border-r" : ""} ${i < 2 ? "border-b" : ""}`}>
                <span className="grid size-12 shrink-0 place-items-center font-mono text-sm font-semibold text-black transition-opacity"
                  style={{ background: d.colour, opacity: on ? 1 : 0.18 }}>{d.code}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-display text-xl font-bold uppercase leading-none ${on ? "" : "text-dim"}`}>{d.name}</span>
                  <span className="mt-1 block text-[13px] text-dim">{d.blurb}</span>
                </span>
                <span className={`font-mono text-[10px] tracking-widest ${on ? "text-hz" : "text-faint"}`}>{on ? "IN" : "OFF"}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel mt-5">
        <SectionLabel n="04">Also check</SectionLabel>
        <div className="grid grid-cols-2 md:grid-cols-4">
          {byPlace("test-setup").filter((m) => m.status === "live" && m.id !== "new-test" && m.id !== "login-testing").map((m) => {
            const on = extras.includes(m.id);
            return (
              <button key={m.id} title={m.blurb} onClick={() => setExtras((l) => (on ? l.filter((x) => x !== m.id) : [...l, m.id]))}
                className="flex items-start gap-2.5 border-b border-r border-line p-4 text-left transition-colors hover:bg-raise">
                <span className={`mt-0.5 grid size-4 shrink-0 place-items-center border ${on ? "border-hz bg-hz text-black" : "border-line2"}`}>{on && <Check className="size-3" strokeWidth={3} />}</span>
                <span className="min-w-0">
                  <span className="block text-[13.5px]">{m.name}</span>
                  <span className="mt-0.5 block text-[11.5px] text-dim">{m.blurb}</span>
                </span>
              </button>
            );
          })}
          {byPlace("test-setup").filter((m) => m.status !== "live").map((m) => (
            <Link key={m.id} href={moduleHref(m)} title={m.blurb}
              className="group flex items-start gap-2.5 border-b border-r border-line p-4 transition-colors hover:bg-raise">
              <span className="mt-0.5 size-4 shrink-0 border border-line2" />
              <span className="min-w-0">
                <span className="block text-[13.5px] text-ink/70 group-hover:text-ink">{m.name}</span>
                <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-widest text-faint">soon</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="panel mt-5">
        <SectionLabel n="05" right="optional · stays on your laptop">Which prompts are risky?</SectionLabel>
        <div className="p-5">
          <p className="text-[14px] text-dim">Paste your app&apos;s project folder. We read your AI coding tool&apos;s history there, test features built from vague prompts first, and show which prompt wrote each bug.</p>
          <div className="mt-3 flex items-stretch">
            <input className="field flex-1 py-3 font-mono text-[13px]" value={folder} onChange={(e) => setFolder(e.target.value)}
              placeholder="C:\Users\you\projects\my-shop" aria-label="Project folder" />
            <button className="btn border-l-0" disabled={!folder.trim() || connecting} onClick={connect}>
              {connecting ? <Loader2 className="size-3.5 animate-spin" /> : null} Connect
            </button>
          </div>
          {projectError && <div className="mt-3"><ErrorBox message={projectError} /></div>}
          {project && (
            <div className="mt-4 border border-line">
              <div className="code border-b border-line px-4 py-2">
                {project.prompts} prompts read · {project.risky.length} risky · {project.has_history ? "AI tool history found" : "no AI tool history"}{project.has_git ? " · git found" : ""}
              </div>
              <ul className="divide-y divide-line">
                {project.health.filter((h) => h.unguarded).map((h) => <li key={h.topic} className="px-4 py-2 text-[14px]"><span className="text-sus">!</span> {h.line}</li>)}
                {project.risky.slice(0, 3).map((r, i) => (
                  <li key={i} className="px-4 py-2 text-[13px]">
                    <span className="text-dim">&ldquo;{r.prompt.slice(0, 140)}{r.prompt.length > 140 ? "…" : ""}&rdquo;</span>
                    <span className="code ml-2 text-faint">{r.topics.join(", ")}{r.routes.length ? ` · ${r.routes.slice(0, 3).join(" ")}` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="panel mt-5">
        <SectionLabel n="06" right="optional · used once, never saved">Pages behind a login?</SectionLabel>
        <div className="p-5">
          <p className="text-[14px] text-dim">Give a <b className="text-ink">test account</b>, never your real one. The AI signs in once, then tests the pages only signed-in users see. Without it, those pages are listed under &ldquo;what we didn&apos;t test&rdquo;.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <label className="code">Sign-in page
              <input className="field mt-1.5 font-mono text-[13px]" value={login.url} onChange={(e) => setLogin({ ...login, url: e.target.value })} placeholder="/login" />
            </label>
            <label className="code">Email or username
              <input className="field mt-1.5 text-[13px]" value={login.username} autoComplete="off" onChange={(e) => setLogin({ ...login, username: e.target.value })} />
            </label>
            <label className="code">Password
              <input type="password" className="field mt-1.5 text-[13px]" value={login.password} autoComplete="new-password" onChange={(e) => setLogin({ ...login, password: e.target.value })} />
            </label>
          </div>
          {url.trim().replace(/\/$/, "") === DEMO_URL.replace(/\/$/, "") && (
            <button className="code mt-3 underline-offset-2 hover:text-ink hover:underline"
              onClick={() => setLogin({ url: "/login", username: "tester@demokart.test", password: "demokart-test-1" })}>
              Use DemoKart&apos;s test account
            </button>
          )}
        </div>
      </section>

      <button className="code mt-5 flex items-center gap-1 hover:text-ink" onClick={() => setAdvanced(!advanced)}>
        <ChevronDown className={`size-3.5 transition ${advanced ? "rotate-180" : ""}`} /> Time and size limits (optional)
      </button>
      {advanced && (
        <section className="panel mt-2 grid gap-4 p-5 md:grid-cols-3">
          {([["max_pages", "Most pages to visit"], ["max_actions", "Most clicks and typing"], ["max_seconds", "Most seconds"]] as const).map(([k, label]) => (
            <label key={k} className="code">{label}
              <input type="number" className="field mt-1.5" value={budget[k]} onChange={(e) => setBudget({ ...budget, [k]: Number(e.target.value) })} />
            </label>
          ))}
        </section>
      )}

      {error && <div className="mt-5"><ErrorBox message={error} /></div>}

      <div className="mt-6 flex flex-wrap items-center gap-5">
        <button onClick={breakIt} disabled={!ready}
          className="group relative overflow-hidden disabled:cursor-not-allowed disabled:opacity-40">
          <span className={`absolute inset-0 ${ready ? "hazard-live" : "hazard"}`} />
          <span className="relative m-[6px] flex items-center gap-3 bg-hz px-10 py-4 font-display text-3xl font-extrabold uppercase tracking-tight text-black transition group-hover:bg-[#fff07a]">
            {busy ? <Loader2 className="size-7 animate-spin" /> : <CrashMark size={28} />} Break it
          </span>
        </button>
        <span className="code">{!owner ? "Tick the permission box first" : `${TESTS.find((t) => t.id === test)?.label} · ${personas.length} AI testers`}</span>
      </div>
    </div>
  );
}
