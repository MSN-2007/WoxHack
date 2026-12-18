"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { CrashMark, Logo } from "@/components/brand";
import { useWindowProgress } from "./progress";
import { CountUp, Decode, Ticker } from "./Decode";
import Showcase from "./Showcase";

// Real findings from DemoKart, shown one at a time in the hero.
const FOUND = [
  "QTY -5 → TOTAL ₹-7,495",
  "PRICE 99999 SENT BY BROWSER → CHARGED ₹99,999",
  "COUPON APPLIED 5× → ₹2,500 OFF A ₹1,499 ORDER",
  "2 CLICKS ON PLACE ORDER → 2 ORDERS",
  "\u201cFREE DELIVERY ABOVE ₹999\u201d → ₹1,299 ORDER CHARGED ₹49",
  "EMPTY SIGN-UP FORM → ACCOUNT CREATED",
];

const STEPS = [
  { n: "01", title: "It explores", text: "First it visits every page, form and button, and draws a map of your app. No setup and no code." },
  { n: "02", title: "It tries to break it", text: "AI testers go in: a hacker, an impatient user, a confused grandparent, a back-door tester and a promise checker. They type -5, double-click Pay, send empty forms and check your own promises, like free delivery above ₹999." },
  { n: "03", title: "It only shows proof", text: "A problem only counts if it breaks twice, each time in a fresh browser. Every bug comes with a screenshot, the steps, and what it costs you in ₹." },
  { n: "04", title: "You fix it. It checks again.", text: "See which prompt wrote the bug, copy the fix into your AI, and press Check if fixed to watch it turn green. Vaccinate your AI so it doesn't make the same mistake again." },
];

/** The landing page around a 3D scene: fixed canvas behind, five scroll steps in front. */
export default function LandingShell({ scene, concept }: { scene: ReactNode; concept: "city" | "xray" }) {
  useWindowProgress();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => {
    const ok = !!document.createElement("canvas").getContext("webgl2");
    const t = setTimeout(() => setWebgl(ok), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="relative bg-bg text-ink">
      <div className="fixed inset-0 z-0">
        {webgl === false
          ? <div className="lab-grid h-full w-full bg-[radial-gradient(ellipse_at_70%_40%,#2a2300,transparent_60%)]" />
          : webgl && scene}
      </div>
      {/* keeps the words readable over the 3D */}
      <div className="pointer-events-none fixed inset-y-0 left-0 z-[1] w-[58%] bg-gradient-to-r from-bg via-bg/75 to-transparent" />

      <header className="fixed inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-bg via-bg/80 to-transparent px-8 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <div className="mr-3 flex border border-line2 bg-bg/70 font-mono text-[10.5px] uppercase tracking-widest backdrop-blur">
            {(["city", "xray"] as const).map((c) => (
              <Link key={c} href={`/landing/${c}`} className={`px-3 py-1.5 ${concept === c ? "bg-hz text-black" : "text-dim hover:text-ink"}`}>
                {c === "city" ? "B · City" : "C · X-ray"}
              </Link>
            ))}
          </div>
          <Link href="/app" className="btn bg-bg/70 backdrop-blur">Open the lab</Link>
        </div>
      </header>

      <main className="relative z-10">
        <section className="flex min-h-screen items-center px-8 md:px-16">
          <div className="max-w-3xl">
            <div className="code"><span className="text-hz">■</span> <Decode text="Crash test lab for AI-built apps" speed={22} /></div>
            <h1 className="mt-5 font-display text-[clamp(52px,7.4vw,112px)] font-extrabold uppercase leading-[0.86] tracking-tight">
              <Decode text="AI built your app." delay={150} /><br /><Decode className="text-hz" text="Our AI breaks it" delay={650} /><br /><Decode text="before your users do." delay={1150} />
            </h1>
            <div className="mt-6 flex items-center gap-3 border-l-2 border-bug bg-bg/60 py-2 pl-3 pr-4 font-mono text-[12.5px] backdrop-blur">
              <span className="size-1.5 shrink-0 animate-blink bg-bug" /><span className="text-bug">PROVEN</span>
              <Ticker lines={FOUND} className="text-ink/90" />
            </div>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink/75">
              Paste a link. AI testers explore your app, try to break it the way real people would, and show you only the bugs they can prove.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/app/missions/new" className="btn btn-hz px-6 py-3.5 text-[13px]"><CrashMark size={18} /> Test my app</Link>
              <Link href="/app" className="btn bg-bg/60 px-6 py-3.5 text-[13px] backdrop-blur">See a real test</Link>
            </div>
            <div className="code mt-16 flex items-center gap-2 text-faint"><span className="h-px w-10 bg-line2" /> scroll to watch it work</div>
          </div>
        </section>

        {STEPS.map((s, i) => (
          <section key={s.n} className="flex min-h-screen items-center px-8 md:px-16">
            <div className="max-w-lg">
              <div className="flex items-center gap-3">
                <span className="bg-hz px-2 py-0.5 font-mono text-[12px] font-semibold text-black">{s.n}</span>
                <span className="h-px w-16 bg-hz/50" />
              </div>
              <h2 className="mt-5 font-display text-[clamp(40px,5vw,76px)] font-extrabold uppercase leading-[0.9] tracking-tight"><Decode text={s.title} /></h2>
              <p className="mt-5 text-[17px] leading-relaxed text-ink/75">{s.text}</p>
              {i === STEPS.length - 1 && (
                <div className="mt-10 border border-line2 bg-bg/70 p-5 backdrop-blur">
                  <div className="code">On our demo shop</div>
                  <div className="mt-2 flex items-end gap-6">
                    <div className="reading text-6xl"><CountUp to={13} /><span className="text-dim">/13</span></div>
                    <div className="pb-1 text-ink/75">hidden bugs caught,<br />zero false alarms</div>
                  </div>
                  <Link href="/app/missions/new" className="btn btn-hz mt-5 px-6 py-3.5 text-[13px]"><CrashMark size={18} /> Break my app</Link>
                </div>
              )}
            </div>
          </section>
        ))}
      </main>
      <div id="story-end" />
      <Showcase />
      <div className="hazard relative z-10 h-2" />
    </div>
  );
}
