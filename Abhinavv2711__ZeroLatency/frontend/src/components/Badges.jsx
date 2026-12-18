import { badgeClass } from './ui'

const severityStyles = {
  critical: 'border-red-600 bg-red-600 text-white dark:border-red-500',
  high: 'border-amber-400 bg-amber-400 text-zinc-950 dark:border-amber-300',
  medium:
    'border-zinc-300 bg-zinc-200 text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200',
}

export function SeverityBadge({ severity }) {
  const key = String(severity || '').toLowerCase()
  const style = severityStyles[key] || severityStyles.medium
  return <span className={`${badgeClass} ${style}`}>{key || 'unknown'}</span>
}

const personaStyles = {
  'red-teamer':
    'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300',
  'systems architect':
    'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300',
  'market critic':
    'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300',
}

export function PersonaBadge({ persona }) {
  const label = persona || 'Unknown persona'
  const style =
    personaStyles[String(label).toLowerCase()] ||
    'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  )
}

export function TypeBadge({ type }) {
  const label = type ? String(type).replace(/_/g, ' ') : 'unknown'
  return (
    <span
      className={`${badgeClass} border-zinc-300 bg-transparent text-zinc-600 dark:border-zinc-700 dark:text-zinc-400`}
    >
      {label}
    </span>
  )
}

const riskStyles = {
  pending:
    'border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400',
  failed:
    'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300',
  passed:
    'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
}

export function RiskStatusBadge({ status }) {
  const key = String(status || 'pending').toLowerCase()
  const style = riskStyles[key] || riskStyles.pending
  return <span className={`${badgeClass} ${style}`}>{key}</span>
}

const bugStatusStyles = {
  fixed:
    'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
  still_failing:
    'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300',
  open: 'border-zinc-300 bg-zinc-200 text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200',
}

export function BugStatusBadge({ bug }) {
  const isFixed = bug.status === 'fixed'
  const key = isFixed
    ? 'fixed'
    : bug.retest_status === 'still_failing'
      ? 'still_failing'
      : 'open'
  const label = key === 'still_failing' ? 'still failing' : key
  return (
    <span className={`${badgeClass} ${bugStatusStyles[key]}`}>{label}</span>
  )
}
