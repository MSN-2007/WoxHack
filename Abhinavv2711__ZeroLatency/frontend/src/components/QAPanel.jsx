import { useMemo, useState } from 'react'
import BugCard from './BugCard'
import { AlertIcon, RouteIcon, Spinner } from './Icons'
import ScreenshotModal from './ScreenshotModal'
import { inputClass, primaryButtonClass } from './ui'

const severityRank = { critical: 0, high: 1, medium: 2 }

const TARGET_PRESETS = [
  { label: 'Clean Baseline', url: 'https://www.google.com' },
  { label: 'Security Flaws', url: 'http://testphp.vulnweb.com' },
  { label: 'Scalability / Slow', url: 'https://the-internet.herokuapp.com/slow' },
]

export default function QAPanel({
  session,
  targetUrl,
  onTargetUrlChange,
  standalone = false,
  qa,
  loading,
  error,
  onRun,
  retesting,
  retestErrors,
  onRetest,
}) {
  const [preview, setPreview] = useState(null)

  const locked = !standalone && !session?.session_id
  const routes = qa?.discovered_routes || []
  const bugs = useMemo(() => {
    return [...(qa?.bugs || [])].sort((a, b) => {
      const aRank = severityRank[String(a.severity).toLowerCase()] ?? 3
      const bRank = severityRank[String(b.severity).toLowerCase()] ?? 3
      return aRank - bRank
    })
  }, [qa])

  const fixedCount = bugs.filter((bug) => bug.status === 'fixed').length
  const openCount = bugs.length - fixedCount
  const currentTarget = targetUrl?.trim() || ''
  const hasTarget = Boolean(currentTarget)
  const blockedReason = locked
    ? 'Locked — start a war room session to unlock adversarial QA.'
    : !hasTarget
      ? 'Target URL required — select a preset or enter a URL to run QA.'
      : ''

  return (
    <section aria-labelledby="qa-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-500">
            {standalone ? 'Standalone QA' : '03 / Adversarial QA'}
          </p>
          <h2
            id="qa-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100"
          >
            Surface Discovery &amp; Break Report
          </h2>
        </div>
        <button
          type="button"
          onClick={onRun}
          disabled={loading || locked || (standalone && !hasTarget)}
          className={`${primaryButtonClass} shrink-0`}
        >
          {loading ? (
            <>
              <Spinner />
              Fuzzing surface…
            </>
          ) : (
            'Run Adversarial QA'
          )}
        </button>
      </div>

      {standalone && (
        <div className="mb-5 rounded-md border border-zinc-200 bg-zinc-50/70 p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">
              Quick demo targets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TARGET_PRESETS.map((preset) => {
                const active = currentTarget === preset.url
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => onTargetUrlChange?.(preset.url)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 font-semibold text-white dark:border-zinc-200 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-zinc-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </div>

          <label
            htmlFor="standalone_target_url"
            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Target URL
          </label>
          <input
            id="standalone_target_url"
            type="url"
            autoComplete="off"
            spellCheck={false}
            value={targetUrl}
            onChange={(event) => onTargetUrlChange?.(event.target.value)}
            placeholder="https://www.google.com or http://testphp.vulnweb.com"
            className={`${inputClass} font-mono text-[13px]`}
          />
        </div>
      )}

      {blockedReason && (
        <p className="mb-4 text-xs text-zinc-500">{blockedReason}</p>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
        >
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!qa && !loading && (
        <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/50 px-5 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900/20">
          <p className="text-sm text-zinc-500">
            No QA run yet. Dispatch the crawler to discover routes and collect
            break reports.
          </p>
        </div>
      )}

      {loading && (
        <div className="mb-5 overflow-hidden rounded-md border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-900/30">
          <div className="flex items-center gap-3 text-sm text-zinc-700 dark:text-zinc-300">
            <Spinner className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            Crawling surface &amp; capturing screenshots…
          </div>
          <div className="relative mt-4 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div className="animate-scan h-full w-1/4 rounded-full bg-zinc-700 dark:bg-zinc-300" />
          </div>
        </div>
      )}

      {qa && (
        <div className="space-y-6">
          <div className="rounded-md border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
                <RouteIcon className="h-4 w-4 text-zinc-500" />
                Discovered Routes
              </h3>
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {routes.length} route{routes.length === 1 ? '' : 's'}
              </span>
            </div>
            {routes.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {routes.map((route, index) => (
                  <li
                    key={`${route}-${index}`}
                    className="break-all rounded-sm border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  >
                    {route}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-zinc-500">
                No routes discovered.
              </p>
            )}
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
                Break Report
              </h3>
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                {bugs.length} finding{bugs.length === 1 ? '' : 's'} · {openCount}{' '}
                open · {fixedCount} fixed
              </span>
            </div>

            {bugs.length === 0 ? (
              <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/50 px-5 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/20">
                No breaks found. Suspiciously quiet.
              </div>
            ) : (
              <div className="grid items-start gap-4">
                {bugs.map((bug) => (
                  <BugCard
                    key={bug.id}
                    bug={bug}
                    retesting={Boolean(retesting[bug.id])}
                    retestError={retestErrors?.[bug.id]}
                    onRetest={onRetest}
                    onPreviewScreenshot={setPreview}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ScreenshotModal preview={preview} onClose={() => setPreview(null)} />
    </section>
  )
}
