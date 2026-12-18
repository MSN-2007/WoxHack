import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [open, onClose]);
}

const Backdrop = ({ onClick }: { onClick?: () => void }) => (
  <motion.div className="fixed inset-0 z-[1000] bg-slate-950/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClick} />
);

/** Centered dialog with spring entrance and blurred backdrop. */
export function Modal({ open, onClose, title, children, className, dismissible = true }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; className?: string; dismissible?: boolean }) {
  useEscape(open && dismissible, onClose);
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <Backdrop onClick={dismissible ? onClose : undefined} />
          <div className="pointer-events-none fixed inset-0 z-[1001] grid place-items-center p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className={cn('card pointer-events-auto max-h-[90vh] w-full max-w-lg overflow-y-auto p-6', className)}
            >
              {(title || dismissible) && (
                <div className="mb-4 flex items-start justify-between gap-4">
                  <h2 className="text-lg font-bold">{title}</h2>
                  {dismissible && (
                    <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/5">
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </div>
              )}
              {children}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Right-hand side drawer. */
export function Drawer({ open, onClose, title, children, width = 'max-w-xl' }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; width?: string }) {
  useEscape(open, onClose);
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <Backdrop onClick={onClose} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className={cn('fixed inset-y-0 right-0 z-[1001] flex w-full flex-col border-l border-line bg-surface shadow-lift', width)}
          >
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0 flex-1">{title}</div>
              <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/5">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="scrollbar-thin flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
