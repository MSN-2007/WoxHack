import { CheckIcon } from './Icons'

const STEPS = [
  { id: 1, label: '1. Idea War Room', detail: 'Adversarial critique' },
  { id: 2, label: '2. Surface Discovery & QA', detail: 'Crawl & break report' },
  { id: 3, label: '3. Break / Fix / Retest', detail: 'Verify fixes' },
]

export default function PipelineStepper({ session, qa, starting, qaLoading }) {
  const bugs = qa?.bugs || []
  const allFixed = bugs.length > 0 && bugs.every((b) => b.status === 'fixed')

  const step1Done = Boolean(session?.session_id)
  const step2Done = Boolean(qa)
  const step3Done = allFixed

  const activeStep = !step1Done ? 1 : !step2Done ? 2 : 3

  function getState(stepId) {
    if (stepId === 1) {
      if (step1Done) return 'done'
      return activeStep === 1 ? 'active' : 'pending'
    }
    if (stepId === 2) {
      if (step2Done) return 'done'
      return activeStep === 2 ? 'active' : 'pending'
    }
    if (step3Done) return 'done'
    return activeStep === 3 ? 'active' : 'pending'
  }

  const isBusy =
    (activeStep === 1 && starting) || (activeStep === 2 && qaLoading)

  return (
    <nav aria-label="Pipeline progress" className="w-full">
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
        {STEPS.map((step) => {
          const state = getState(step.id)
          const busy = isBusy && state === 'active'

          return (
            <li
              key={step.id}
              className={`flex items-center gap-3 rounded-md border px-3.5 py-2.5 transition-colors ${
                state === 'done'
                  ? 'border-emerald-300 bg-emerald-50/70 text-zinc-900 dark:border-emerald-500/30 dark:bg-emerald-500/5 dark:text-zinc-100'
                  : state === 'active'
                    ? 'border-zinc-400 bg-zinc-100/80 text-zinc-900 dark:border-zinc-500 dark:bg-zinc-900/90 dark:text-zinc-100'
                    : 'border-zinc-200 bg-zinc-50/60 text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-950/60 dark:text-zinc-500'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-semibold transition-colors ${
                  state === 'done'
                    ? 'border-emerald-400 bg-emerald-100 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : state === 'active'
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-200 dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border-zinc-300 bg-white text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-600'
                }`}
              >
                {state === 'done' ? <CheckIcon className="h-3.5 w-3.5" /> : step.id}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-xs font-semibold tracking-tight">
                    {step.label}
                  </span>
                  {busy && (
                    <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500 dark:bg-amber-400" />
                  )}
                </div>
                <p className="truncate font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  {state === 'done'
                    ? 'Completed'
                    : busy
                      ? 'Running…'
                      : state === 'active'
                        ? step.detail
                        : 'Pending'}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
