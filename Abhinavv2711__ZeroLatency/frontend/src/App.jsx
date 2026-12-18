import { useEffect, useState } from 'react'
import { retestBug, runAdversarialQA, startWarRoom } from './api'
import { MoonIcon, SunIcon } from './components/Icons'
import InputForm from './components/InputForm'
import LandingPage from './components/LandingPage'
import PipelineStepper from './components/PipelineStepper'
import QAPanel from './components/QAPanel'
import ScoreMeter from './components/ScoreMeter'
import WarRoomFeed from './components/WarRoomFeed'

const THEME_KEY = 'redroom_theme'

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'qa', label: 'QA Testing' },
  { id: 'war-room', label: 'War Room' },
  { id: 'full', label: 'QA & War Room' },
]

const initialForm = {
  project_name: '',
  idea_summary: '',
  target_url: '',
  api_spec_url: '',
}

function getInitialTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export default function App() {
  const [page, setPage] = useState('home')
  const [theme, setTheme] = useState(getInitialTheme)
  const [form, setForm] = useState(initialForm)
  const [session, setSession] = useState(null)
  const [score, setScore] = useState(null)

  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')

  const [qa, setQa] = useState(null)
  const [qaLoading, setQaLoading] = useState(false)
  const [qaError, setQaError] = useState('')

  const [retesting, setRetesting] = useState({})
  const [retestErrors, setRetestErrors] = useState({})

  useEffect(() => {
    const isDark = theme === 'dark'
    document.documentElement.classList.toggle('dark', isDark)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }, [theme])

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  function handleLaunchDemo() {
    setForm({
      project_name: 'Atlas Checkout',
      idea_summary:
        'B2B checkout API handling payment tokens, webhooks, and session auth.',
      target_url: 'http://testphp.vulnweb.com',
      api_spec_url: '',
    })
    setPage('full')
  }

  function handleFieldChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleStart(event) {
    event.preventDefault()
    if (starting) return

    const projectName = form.project_name.trim()
    const ideaSummary = form.idea_summary.trim()
    if (!projectName || !ideaSummary) {
      setStartError('Project name and idea summary are required.')
      return
    }

    setStarting(true)
    setStartError('')

    const payload = {
      project_name: projectName,
      idea_summary: ideaSummary,
    }
    if (form.target_url.trim()) payload.target_url = form.target_url.trim()
    if (form.api_spec_url.trim()) payload.api_spec_url = form.api_spec_url.trim()

    try {
      const data = await startWarRoom(payload)
      setSession({
        session_id: data.session_id,
        status: data.status || 'debating',
        rounds: Array.isArray(data.rounds) ? data.rounds : [],
        risk_checklist: Array.isArray(data.risk_checklist)
          ? data.risk_checklist
          : [],
      })
      if (typeof data.hardened_score === 'number') {
        setScore(data.hardened_score)
      }
      setQa(null)
      setQaError('')
      setRetesting({})
      setRetestErrors({})
    } catch (err) {
      setStartError(err.message || 'Could not start the war room.')
    } finally {
      setStarting(false)
    }
  }

  async function handleRunQA() {
    if (qaLoading) return

    const targetUrl = form.target_url.trim()
    if (!targetUrl) {
      setQaError('Enter a target URL before running QA.')
      return
    }

    setQaLoading(true)
    setQaError('')

    try {
      let activeSession = session
      if (!activeSession?.session_id) {
        const seedData = await startWarRoom({
          project_name: form.project_name.trim() || 'Standalone QA Target',
          idea_summary:
            form.idea_summary.trim() ||
            `Autonomous QA surface scan for ${targetUrl}`,
          target_url: targetUrl,
        })
        activeSession = {
          session_id: seedData.session_id,
          status: seedData.status || 'debating',
          rounds: Array.isArray(seedData.rounds) ? seedData.rounds : [],
          risk_checklist: Array.isArray(seedData.risk_checklist)
            ? seedData.risk_checklist
            : [],
        }
        setSession(activeSession)
        if (typeof seedData.hardened_score === 'number') {
          setScore(seedData.hardened_score)
        }
      }

      const riskIds = (activeSession.risk_checklist || [])
        .map((item) => item.id)
        .filter(Boolean)

      const data = await runAdversarialQA({
        session_id: activeSession.session_id,
        target_url: targetUrl,
        risk_checklist: riskIds,
      })

      setQa({
        discovered_routes: Array.isArray(data.discovered_routes)
          ? data.discovered_routes
          : [],
        bugs: (Array.isArray(data.bugs) ? data.bugs : []).map((bug) => ({
          ...bug,
          retest_status: null,
        })),
      })
      if (typeof data.hardened_score === 'number') {
        setScore(data.hardened_score)
      }
      setRetesting({})
      setRetestErrors({})
    } catch (err) {
      setQaError(err.message || 'Adversarial QA failed.')
    } finally {
      setQaLoading(false)
    }
  }

  async function handleRetest(bugId) {
    if (!session?.session_id || retesting[bugId]) return

    setRetesting((prev) => ({ ...prev, [bugId]: true }))
    setRetestErrors((prev) => {
      if (!prev[bugId]) return prev
      const next = { ...prev }
      delete next[bugId]
      return next
    })

    try {
      const data = await retestBug({
        session_id: session.session_id,
        bug_id: bugId,
      })

      setQa((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          bugs: prev.bugs.map((bug) =>
            bug.id === bugId
              ? {
                  ...bug,
                  status: data.status === 'fixed' ? 'fixed' : 'open',
                  retest_status: data.status,
                  evidence_log: data.evidence_log || bug.evidence_log,
                }
              : bug,
          ),
        }
      })
      if (typeof data.hardened_score === 'number') {
        setScore(data.hardened_score)
      }
    } catch (err) {
      setRetestErrors((prev) => ({
        ...prev,
        [bugId]: err.message || 'Retest failed.',
      }))
    } finally {
      setRetesting((prev) => ({ ...prev, [bugId]: false }))
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800/90 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setPage('home')}
              className="flex cursor-pointer items-center gap-3 text-left"
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-sm bg-red-600 font-mono text-sm font-bold text-white"
                aria-hidden="true"
              >
                R
              </div>
              <div>
                <div className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  RedRoom <span className="text-red-600 dark:text-red-500">AI</span>
                </div>
                <div className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 sm:block">
                  Adversarial War Room + QA
                </div>
              </div>
            </button>

            <nav
              aria-label="Primary pages"
              className="inline-flex flex-wrap rounded-md border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPage(item.id)}
                  className={`cursor-pointer rounded-sm px-2.5 py-1 text-xs font-medium transition ${
                    page === item.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {session?.session_id ? (
              <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Active
                </span>
                <span
                  className="max-w-[140px] truncate font-mono text-[11px] text-zinc-900 dark:text-zinc-200"
                  title={session.session_id}
                >
                  {session.session_id}
                </span>
              </div>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/40">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-700" />
                No active session
              </span>
            )}

            {score !== null && <ScoreMeter score={score} />}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 transition hover:border-zinc-400 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
            >
              {theme === 'dark' ? (
                <SunIcon className="h-4 w-4" />
              ) : (
                <MoonIcon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-5 py-8 sm:px-6 sm:py-10">
        {page === 'home' && (
          <LandingPage
            onNavigate={setPage}
            onLaunchDemo={handleLaunchDemo}
          />
        )}

        {page === 'qa' && (
          <QAPanel
            session={session}
            targetUrl={form.target_url}
            onTargetUrlChange={(val) => handleFieldChange('target_url', val)}
            standalone
            qa={qa}
            loading={qaLoading}
            error={qaError}
            onRun={handleRunQA}
            retesting={retesting}
            retestErrors={retestErrors}
            onRetest={handleRetest}
          />
        )}

        {page === 'war-room' && (
          <>
            <InputForm
              form={form}
              onChange={handleFieldChange}
              onSubmit={handleStart}
              loading={starting}
              error={startError}
            />
            <WarRoomFeed session={session} />
          </>
        )}

        {page === 'full' && (
          <>
            <PipelineStepper
              session={session}
              qa={qa}
              starting={starting}
              qaLoading={qaLoading}
            />

            <InputForm
              form={form}
              onChange={handleFieldChange}
              onSubmit={handleStart}
              loading={starting}
              error={startError}
            />

            <div className="grid items-start gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <WarRoomFeed session={session} />
              </div>
              <div className="lg:col-span-7">
                <QAPanel
                  session={session}
                  targetUrl={form.target_url}
                  qa={qa}
                  loading={qaLoading}
                  error={qaError}
                  onRun={handleRunQA}
                  retesting={retesting}
                  retestErrors={retestErrors}
                  onRetest={handleRetest}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-900">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>RedRoom AI · Break → Fix → Retest</span>
          <span>API · localhost:8000</span>
        </div>
      </footer>
    </div>
  )
}
