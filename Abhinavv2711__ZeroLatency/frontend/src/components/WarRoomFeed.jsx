import { PersonaBadge, RiskStatusBadge, SeverityBadge } from './Badges'
import { CheckIcon, CircleIcon, XIcon } from './Icons'

const personaCardBorder = {
  'red-teamer': 'border-l-2 border-l-red-500/70',
  'systems architect': 'border-l-2 border-l-sky-500/70',
  'market critic': 'border-l-2 border-l-amber-500/70',
}

function RiskIcon({ status }) {
  const key = String(status || 'pending').toLowerCase()
  if (key === 'passed') {
    return <CheckIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
  }
  if (key === 'failed') {
    return <XIcon className="h-4 w-4 text-red-600 dark:text-red-400" />
  }
  return <CircleIcon className="h-4 w-4 text-zinc-400 dark:text-zinc-600" />
}

export default function WarRoomFeed({ session }) {
  if (!session) {
    return (
      <section aria-labelledby="war-room-heading">
        <div className="mb-4">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-500">
            02 / Live War Room Feed
          </p>
          <h2
            id="war-room-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100"
          >
            War Room Feed
          </h2>
        </div>
        <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/50 px-5 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900/20">
          <p className="text-sm text-zinc-500">
            No session yet. Submit the briefing above to convene the war room.
          </p>
        </div>
      </section>
    )
  }

  const rounds = (session.rounds || [])
    .map((round, index) => ({ ...round, _index: index }))
    .sort((a, b) => (Number(a.round) || 0) - (Number(b.round) || 0) || a._index - b._index)
  const checklist = session.risk_checklist || []
  const failedCount = checklist.filter(
    (item) => String(item.status).toLowerCase() === 'failed',
  ).length

  return (
    <section aria-labelledby="war-room-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-500">
            02 / Live War Room Feed
          </p>
          <h2
            id="war-room-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100"
          >
            War Room Feed
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
            </span>
            {session.status || 'debating'}
          </span>
          {session.session_id && (
            <span
              className="max-w-[200px] truncate rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-1 font-mono text-[10px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              title={session.session_id}
            >
              {session.session_id}
            </span>
          )}
        </div>
      </div>

      {rounds.length === 0 ? (
        <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/50 px-5 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/20">
          No critiques returned for this session.
        </div>
      ) : (
        <ol className="space-y-3">
          {rounds.map((round, index) => {
            const accent =
              personaCardBorder[String(round.persona || '').toLowerCase()] || ''
            return (
              <li
                key={`${round.round}-${round.persona}-${round._index}`}
                className={`animate-fade-up rounded-md border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700 ${accent}`}
                style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
              >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">
                  Round {round.round ?? '—'}
                </span>
                <PersonaBadge persona={round.persona} />
                <SeverityBadge severity={round.severity} />
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
                {round.critique}
              </p>
              {round.source_note && (
                <p className="mt-3 border-l-2 border-zinc-300 pl-3 font-mono text-[11px] leading-relaxed text-zinc-500 dark:border-zinc-700">
                  {round.source_note}
                </p>
              )}
            </li>
            )
          })}
        </ol>
      )}

      <div className="mt-7">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
            Risk Checklist
          </h3>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {checklist.length} item{checklist.length === 1 ? '' : 's'}
            {failedCount > 0 ? ` · ${failedCount} failed` : ''}
          </span>
        </div>

        {checklist.length === 0 ? (
          <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50/50 px-5 py-6 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/20">
            No risks were listed for this session.
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-md border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/40">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-4"
              >
                <div className="flex shrink-0 items-center gap-2 sm:w-24">
                  <RiskIcon status={item.status} />
                  <span className="font-mono text-[11px] text-zinc-500">
                    {item.id}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-mono text-xs text-zinc-900 dark:text-zinc-200">
                      {item.target}
                    </span>
                    <RiskStatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.hypothesis}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
