import { env } from '../config/env';
import { logger } from '../utils/logger';
import { rescoreActiveRequests } from './requestService';
import { escalateDueAlerts } from './alertService';

/**
 * Background jobs:
 *  - every RESCORE_INTERVAL_SECONDS (60 s): add waiting-time points to pending requests and push changes;
 *  - every ESCALATION_CHECK_SECONDS (5 s): escalate alerts whose check-in deadline has passed.
 * Each job guards against overlapping runs.
 */
export function startScheduler() {
  let rescoring = false;
  let escalating = false;

  const rescore = setInterval(async () => {
    if (rescoring) return;
    rescoring = true;
    try {
      const changed = await rescoreActiveRequests();
      if (changed) logger.info({ changed }, 'Re-scored waiting requests');
    } catch (err) {
      logger.error({ err }, 'Re-scoring failed');
    } finally {
      rescoring = false;
    }
  }, env.RESCORE_INTERVAL_SECONDS * 1000);

  const escalate = setInterval(async () => {
    if (escalating) return;
    escalating = true;
    try {
      const n = await escalateDueAlerts();
      if (n) logger.info({ alerts: n }, 'Escalated unresponsive people');
    } catch (err) {
      logger.error({ err }, 'Escalation check failed');
    } finally {
      escalating = false;
    }
  }, env.ESCALATION_CHECK_SECONDS * 1000);

  return () => {
    clearInterval(rescore);
    clearInterval(escalate);
  };
}
