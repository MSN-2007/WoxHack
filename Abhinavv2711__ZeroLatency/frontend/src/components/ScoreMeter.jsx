import { useEffect, useRef, useState } from 'react'

function clampScore(score) {
  const numeric = Number(score)
  if (!Number.isFinite(numeric)) return 0
  return Math.min(100, Math.max(0, Math.round(numeric)))
}

function getScoreTheme(value) {
  if (value >= 80) {
    return {
      bar: 'bg-emerald-500 dark:bg-emerald-400',
      text: 'text-emerald-600 dark:text-emerald-400',
      ring: 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10',
      label: 'Hardened',
    }
  }
  if (value >= 50) {
    return {
      bar: 'bg-amber-500 dark:bg-amber-400',
      text: 'text-amber-600 dark:text-amber-400',
      ring: 'border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10',
      label: 'Moderate',
    }
  }
  return {
    bar: 'bg-red-600 dark:bg-red-500',
    text: 'text-red-600 dark:text-red-400',
    ring: 'border-red-300 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10',
    label: 'At Risk',
  }
}

export default function ScoreMeter({ score }) {
  const target = score === null || score === undefined ? null : clampScore(score)
  const [displayValue, setDisplayValue] = useState(target ?? 0)
  const [delta, setDelta] = useState(null)
  const prevTargetRef = useRef(target)

  useEffect(() => {
    if (target === null) {
      prevTargetRef.current = null
      return
    }

    const startValue = prevTargetRef.current ?? target
    const diff = target - startValue
    prevTargetRef.current = target

    if (diff !== 0) {
      setDelta(diff)
    }

    const duration = 550
    const startTime = performance.now()
    let frameId

    function tick(now) {
      const progress = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplayValue(Math.round(startValue + diff * eased))
      if (progress < 1) {
        frameId = requestAnimationFrame(tick)
      }
    }

    frameId = requestAnimationFrame(tick)
    const clearTimer = diff !== 0 ? setTimeout(() => setDelta(null), 2200) : null

    return () => {
      cancelAnimationFrame(frameId)
      if (clearTimer) clearTimeout(clearTimer)
    }
  }, [target])

  if (target === null) return null

  const theme = getScoreTheme(target)

  return (
    <div className="flex items-center gap-3 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="text-right">
        <div className="flex items-center justify-end gap-1.5">
          <span className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-zinc-500">
            Hardened Score
          </span>
          <span
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider transition-colors duration-500 ${theme.ring} ${theme.text}`}
          >
            {theme.label}
          </span>
        </div>
        <div className="mt-0.5 flex items-baseline justify-end gap-1.5 font-mono leading-none">
          {delta !== null && (
            <span
              className={`animate-fade-up text-[11px] font-semibold tabular-nums ${
                delta > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {delta > 0 ? `+${delta}` : delta}
            </span>
          )}
          <span
            className={`text-xl font-semibold tabular-nums transition-colors duration-500 ${theme.text}`}
          >
            {displayValue}
          </span>
          <span className="text-[11px] text-zinc-500">/100</span>
        </div>
      </div>

      <div
        className="h-2 w-24 overflow-hidden rounded-full bg-zinc-200 sm:w-32 dark:bg-zinc-800"
        role="progressbar"
        aria-label="Hardened score"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={target}
      >
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${theme.bar}`}
          style={{ width: `${target}%` }}
        />
      </div>
    </div>
  )
}
