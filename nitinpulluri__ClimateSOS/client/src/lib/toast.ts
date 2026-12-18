import { toast } from 'sonner';
import { errorMessage } from './api';

/** Consistent toasts for every success, failure and live event. */
export const notify = {
  success: (msg: string, description?: string) => toast.success(msg, { description }),
  error: (err: unknown, retry?: () => void) =>
    toast.error(errorMessage(err), retry ? { action: { label: 'Retry', onClick: retry } } : undefined),
  info: (msg: string, description?: string) => toast(msg, { description }),
  critical: (msg: string, description?: string, onClick?: () => void) =>
    toast.error(msg, {
      description,
      duration: 8000,
      action: onClick ? { label: 'Open', onClick } : undefined,
    }),
};
