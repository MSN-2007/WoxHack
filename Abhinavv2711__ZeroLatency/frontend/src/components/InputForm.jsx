import { AlertIcon, ArrowRightIcon, Spinner } from './Icons'
import { inputClass, primaryButtonClass } from './ui'

const TARGET_PRESETS = [
  { label: 'Clean Baseline', url: 'https://www.google.com' },
  { label: 'Security Flaws', url: 'http://testphp.vulnweb.com' },
  { label: 'Scalability / Slow', url: 'https://the-internet.herokuapp.com/slow' },
]

function Label({ htmlFor, children, optional = false }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 flex items-baseline justify-between gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300"
    >
      <span>{children}</span>
      {optional && (
        <span className="font-mono text-[10px] font-normal uppercase tracking-wider text-zinc-400 dark:text-zinc-600">
          optional
        </span>
      )}
    </label>
  )
}

export default function InputForm({
  form,
  onChange,
  onSubmit,
  loading,
  error,
}) {
  const currentTarget = form.target_url.trim()

  return (
    <section aria-labelledby="briefing-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-500">
            01 / Briefing
          </p>
          <h2
            id="briefing-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-100"
          >
            Submit the idea. Let the room tear it apart.
          </h2>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-md border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/40"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="project_name">Project name</Label>
            <input
              id="project_name"
              name="project_name"
              type="text"
              required
              autoComplete="off"
              value={form.project_name}
              onChange={(event) => onChange('project_name', event.target.value)}
              placeholder="e.g. Atlas Checkout"
              className={inputClass}
            />
          </div>

          <div>
            <Label htmlFor="api_spec_url" optional>
              API spec URL
            </Label>
            <input
              id="api_spec_url"
              name="api_spec_url"
              type="url"
              autoComplete="off"
              spellCheck={false}
              value={form.api_spec_url}
              onChange={(event) => onChange('api_spec_url', event.target.value)}
              placeholder="https://example.com/openapi.json"
              className={`${inputClass} font-mono text-[13px]`}
            />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="idea_summary">Idea summary</Label>
            <textarea
              id="idea_summary"
              name="idea_summary"
              required
              rows={3}
              value={form.idea_summary}
              onChange={(event) => onChange('idea_summary', event.target.value)}
              placeholder="What are you building, for whom, and what has to go right?"
              className={`${inputClass} min-h-[84px] resize-y leading-relaxed`}
            />
          </div>

          <div className="sm:col-span-2">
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
                      onClick={() => onChange('target_url', preset.url)}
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

            <Label htmlFor="target_url" optional>
              Target URL
            </Label>
            <input
              id="target_url"
              name="target_url"
              type="url"
              autoComplete="off"
              spellCheck={false}
              value={form.target_url}
              onChange={(event) => onChange('target_url', event.target.value)}
              placeholder="https://www.google.com or http://testphp.vulnweb.com"
              className={`${inputClass} font-mono text-[13px]`}
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
          >
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-zinc-500">
            Three adversarial personas critique the idea and return a risk
            checklist for QA.
          </p>
          <button
            type="submit"
            disabled={loading}
            className={`${primaryButtonClass} shrink-0`}
          >
            {loading ? (
              <>
                <Spinner />
                Running 3-persona adversarial debate…
              </>
            ) : (
              <>
                Start War Room
                <ArrowRightIcon />
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  )
}
