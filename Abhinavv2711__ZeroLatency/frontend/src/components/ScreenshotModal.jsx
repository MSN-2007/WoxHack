import { useEffect } from 'react'
import { XIcon } from './Icons'

export default function ScreenshotModal({ preview, onClose }) {
  useEffect(() => {
    if (!preview) return
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [preview, onClose])

  if (!preview) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Screenshot preview for ${preview.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="animate-fade-up flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-md border border-zinc-300 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-950"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {preview.title}
            </h3>
            <p className="truncate font-mono text-[11px] text-zinc-500">
              {preview.path}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={preview.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-[11px] text-zinc-700 transition hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
            >
              Open raw
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close screenshot preview"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-zinc-300 bg-zinc-50 text-zinc-700 transition hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-white"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="scroll-thin flex-1 overflow-auto bg-zinc-100 p-4 dark:bg-zinc-900/40">
          <img
            src={preview.url}
            alt={`Full screenshot for ${preview.title}`}
            className="mx-auto max-h-[75vh] w-auto rounded-sm border border-zinc-200 object-contain dark:border-zinc-800"
          />
        </div>
      </div>
    </div>
  )
}
