import Link from "next/link";
import { byPlace, moduleHref } from "@/content/modules";
import { Masthead } from "@/components/ui";

export default function SettingsPage() {
  return (
    <div className="max-w-4xl">
      <Masthead code="Settings" title="Settings" sub="Connect BreakMyApp to your team's tools. These arrive after the hackathon." />
      <div className="grid gap-px border border-line bg-line md:grid-cols-2">
        {byPlace("settings").map((m) => (
          <Link key={m.id} href={moduleHref(m)} className="group bg-panel p-5 transition-colors hover:bg-raise">
            <div className="flex items-start justify-between gap-3">
              <div className="font-display text-2xl font-extrabold uppercase leading-none group-hover:text-hz">{m.name}</div>
              <span className="shrink-0 border border-line2 px-1.5 font-mono text-[9.5px] uppercase tracking-widest text-dim">soon</span>
            </div>
            <p className="mt-2 text-dim">{m.blurb}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
