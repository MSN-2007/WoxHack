import { useState } from 'react'
import { resolveAssetUrl } from '../api'
import { BugStatusBadge, SeverityBadge, TypeBadge } from './Badges'
import { CheckIcon, ImageIcon, RefreshIcon, Spinner } from './Icons'
import { secondaryButtonClass } from './ui'

function SectionLabel({ children }) {
  return (
    <div className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">
      {children}
    </div>
  )
}

export default function BugCard({
  bug,
  retesting,
  retestError,
  onRetest,
  onPreviewScreenshot,
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const [stepsOpen, setStepsOpen] = useState(false)

  const screenshotUrl = bug.screenshot_path
    ? resolveAssetUrl(bug.screenshot_path)
    : ''
  const replaySteps = Array.isArray(bug.replay_steps) ? bug.replay_steps : []
  const isFixed = bug.status === 'fixed'

  return (
    <article
      className={`flex flex-col rounded-md border transition-all duration-300 ${
        isFixed
          ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-500/40 dark:bg-emerald-950/10'
          : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800/80">
        <SeverityBadge severity={bug.severity} />
        <TypeBadge type={bug.type} />
        <span className="font-mono text-[10px] text-zinc-500">{bug.id}</span>
        <span className="ml-auto">
          <BugStatusBadge bug={bug} />
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3.5 px-4 py-4">
        <h4 className="text-[15px] font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
          {bug.title || 'Untitled finding'}
        </h4>

        <div className="rounded-sm border border-zinc-200 bg-zinc-50 dark:border-zinc-800/80 dark:bg-zinc-950/50">
          <button
            type="button"
            onClick={() => setStepsOpen((prev) => !prev)}
            aria-expanded={stepsOpen}
            className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-600 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <span>Replay steps ({replaySteps.length})</span>
            <span className="text-zinc-500">{stepsOpen ? 'Hide −' : 'Show +'}</span>
          </button>
          {stepsOpen && (
            <div className="border-t border-zinc-200 px-3 py-2.5 dark:border-zinc-800/80">
              {replaySteps.length > 0 ? (
                <ol className="space-y-1.5">
                  {replaySteps.map((step, index) => (
                    <li
                      key={index}
                      className="flex gap-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
                    >
                      <span className="w-4 shrink-0 font-mono text-[11px] text-zinc-500">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 break-words">{step}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-xs text-zinc-500">No replay steps captured.</p>
              )}
            </div>
          )}
        </div>

        <div>
          <SectionLabel>Evidence log</SectionLabel>
          <pre className="scroll-thin mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-sm border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            {bug.evidence_log || '—'}
          </pre>
        </div>

        <div>
          <SectionLabel>Screenshot</SectionLabel>
          {screenshotUrl && !imageFailed ? (
            <div className="mt-1.5">
              <button
                type="button"
                onClick={() =>
                  onPreviewScreenshot?.({
                    url: screenshotUrl,
                    title: bug.title || bug.id,
                    path: bug.screenshot_path,
                  })
                }
                className="group relative block w-full cursor-zoom-in overflow-hidden rounded-sm border border-zinc-200 bg-zinc-50 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 dark:border-zinc-800 dark:bg-zinc-950"
                title="Click to enlarge screenshot"
              >
                <img
                  src={screenshotUrl}
                  alt={`Screenshot evidence for ${bug.title || bug.id}`}
                  loading="lazy"
                  onError={() => setImageFailed(true)}
                  className="max-h-40 w-full object-cover object-top transition group-hover:opacity-85"
                />
                <span className="absolute right-2 bottom-2 rounded-sm border border-zinc-300 bg-white/95 px-2 py-0.5 font-mono text-[10px] text-zinc-800 opacity-0 transition group-hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-950/90 dark:text-zinc-300">
                  Expand
                </span>
              </button>
              <p
                className="mt-1 truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-600"
                title={bug.screenshot_path}
              >
                {bug.screenshot_path}
              </p>
            </div>
          ) : (
            <div className="mt-1.5 flex items-center gap-2 rounded-sm border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60">
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span>
                {imageFailed
                  ? 'Screenshot could not be loaded.'
                  : 'No screenshot captured.'}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800/80">
        {retestError && (
          <p role="alert" className="min-w-0 flex-1 text-xs leading-relaxed text-red-600 dark:text-red-400">
            {retestError}
          </p>
        )}
        <button
          type="button"
          onClick={() => onRetest(bug.id)}
          disabled={retesting}
          className={`${secondaryButtonClass} ml-auto shrink-0 ${
            isFixed
              ? 'border-emerald-300 text-emerald-700 hover:border-emerald-400 dark:border-emerald-500/40 dark:text-emerald-300'
              : ''
          }`}
        >
          {retesting ? (
            <>
              <Spinner className="h-3.5 w-3.5" />
              Retesting fix…
            </>
          ) : isFixed ? (
            <>
              <CheckIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Retest Fix
            </>
          ) : (
            <>
              <RefreshIcon className="h-3.5 w-3.5" />
              Retest Fix
            </>
          )}
        </button>
      </div>
    </article>
  )
}
