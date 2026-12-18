import Link from "next/link";
import { notFound } from "next/navigation";
import { modules, PLACE_LABEL } from "@/content/modules";
import { CrashMark } from "@/components/brand";

// Every upcoming feature is known at build time, so these preview pages are fully static.
export function generateStaticParams() {
  return modules.filter((m) => !m.href).map((m) => ({ id: m.id }));
}

export default async function FeaturePreview({ params }: PageProps<"/app/modules/[id]">) {
  const { id } = await params;
  const mod = modules.find((m) => m.id === id);
  if (!mod) notFound();
  return (
    <div className="max-w-4xl">
      <div className="code"><Link href="/app" className="hover:text-hz">Home</Link> / coming soon · lives in: {PLACE_LABEL[mod.place]}</div>
      <header className="mt-3 border-b border-line pb-5">
        <span className="bg-sus px-1.5 py-[1px] font-mono text-[10px] font-semibold uppercase tracking-widest text-black">Coming soon</span>
        <h1 className="mt-3 font-display text-5xl font-extrabold uppercase leading-[0.9] tracking-tight">{mod.name}</h1>
        <p className="mt-3 max-w-2xl text-[16px] text-ink/85">{mod.blurb}</p>
      </header>
      {mod.details && (
        <ol className="mt-5 grid gap-px border border-line bg-line md:grid-cols-2">
          {mod.details.map((d, i) => (
            <li key={d} className="flex gap-3 bg-panel p-4"><span className="font-mono text-[11px] text-hz">{String(i + 1).padStart(2, "0")}</span><span>{d}</span></li>
          ))}
        </ol>
      )}
      <div className="panel relative mt-6 overflow-hidden">
        <div className="hazard h-2" />
        <div className="grid h-56 place-items-center">
          <div className="text-center">
            <CrashMark size={44} tone="dim" className="mx-auto" />
            <div className="mt-4 font-display text-3xl font-extrabold uppercase text-dim">Not built yet</div>
            <div className="mt-2 text-dim">This is a preview of what&apos;s coming. There are no results to show.</div>
          </div>
        </div>
        <div className="hazard h-2" />
      </div>
    </div>
  );
}
