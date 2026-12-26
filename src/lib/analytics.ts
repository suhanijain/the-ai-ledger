import type { AnalyticsEventType } from '../../shared/types';

const VISITOR_KEY = 'agentic_ledger_visitor_id_v1';
const SESSION_KEY = 'agentic_ledger_session_id_v1';
const SESSION_STARTED_KEY = 'agentic_ledger_session_started_v1';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getVisitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = generateId('v');
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return 'v_ephemeral';
  }
}

export function getSessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = generateId('s');
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return 's_ephemeral';
  }
}

export function trackEvent(
  eventType: AnalyticsEventType,
  details?: { viewName?: string; targetId?: string; referrer?: string }
): void {
  const payload = JSON.stringify({
    visitorId: getVisitorId(),
    sessionId: getSessionId(),
    eventType,
    viewName: details?.viewName,
    targetId: details?.targetId,
    referrer: details?.referrer ?? (typeof document !== 'undefined' ? document.referrer : ''),
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const ok = navigator.sendBeacon('/api/analytics/event', blob);
      if (ok) return;
    }
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Analytics must never interrupt reading experience
  }
}

export function trackSessionStartOnce(initialView: string): void {
  try {
    if (sessionStorage.getItem(SESSION_STARTED_KEY)) return;
    sessionStorage.setItem(SESSION_STARTED_KEY, '1');
  } catch {
    // Continue
  }
  trackEvent('session_start', {
    viewName: initialView,
    referrer: typeof document !== 'undefined' ? document.referrer : 'direct',
  });
}
