import { declinesMeasurement } from './measurement-preferences';
import { SITE } from './site-config';

// Public publication labels, not visitor IDs. Never interpret as proof of origin,
// consent, or authorization. Only accept IDs actually assigned by the calendar.
const KEY = 'jamm.publication.v1';
const WINDOW = 30 * 60_000;

export function pilotLabel(code: string | null): string | undefined {
  const parts = /^JAMM-S0([1-6])-([ABC])-(FB|IG|YT|TT)-(FR|WO|EN)$/.exec(code ?? '');
  if (!parts || parts[0] !== code) return;
  const week = Number(parts[1]) - 1;
  const day = ('ABC'.indexOf(parts[2]) + week) % 3;
  const network = ['FB', 'IG', 'YT', 'TT'].indexOf(parts[3]);
  if (parts[4] !== ['FR', 'WO', 'EN'][(day + week + network) % 3]) return;
  return code;
}

// On browsers with writable reads but blocked updates, never reuse a stale
// stored campaign in place of the new URL. The in-memory fallback expires too.
let fallback: [string, number] | null | undefined;

export function rememberPublication(): void {
  if (typeof window === 'undefined' || declinesMeasurement()) return;
  const params = new URLSearchParams(window.location.search);
  if (!Array.from(params.keys()).some(k => k.startsWith('utm_'))) return;
  const values = params.getAll('utm_campaign');
  const code = values.length === 1 && pilotLabel(values[0]);
  fallback = code ? [code, Date.now()] : null;
  try {
    window.sessionStorage.removeItem(KEY);
    if (fallback) window.sessionStorage.setItem(KEY, JSON.stringify(fallback));
    fallback = undefined;
  } catch { /* Only retain the public reference on this document. */ }
}

function currentPublication(): string | undefined {
  if (typeof window === 'undefined' || declinesMeasurement()) return;
  try {
    const stored = fallback === undefined ? JSON.parse(window.sessionStorage.getItem(KEY) || 'null') : fallback;
    if (Array.isArray(stored) && typeof stored[1] === 'number' && typeof stored[0] === 'string') {
      const age = Date.now() - stored[1];
      if (age >= 0 && age < WINDOW) return pilotLabel(stored[0]);
    }
  } catch { /* No session context. */ }
}

// The intake mirror already carries the complete message. Never trim a visitor's
// text to make room for a reference, or add one after the request was sealed.
export function withPublication(message: string | undefined): string | undefined {
  const code = currentPublication();
  if (!code) return message;
  const suffix = '[' + code + ']';
  if (message?.endsWith(suffix)) return message;
  const composed = message ? message + '\n\n' + suffix : suffix;
  return composed.length <= 2000 ? composed : message;
}

export function prepareWhatsApp(event: Event): void {
  const target = event.target;
  if (!(target instanceof Element) || target.closest('[data-chat-private]')) return;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (!link || !link.href.startsWith(SITE.whatsappUrl)) return;
  const url = new URL(link.href);
  if (url.origin + url.pathname !== SITE.whatsappUrl || url.username || url.password) return;
  const message = url.searchParams.get('text') ?? undefined;
  const composed = withPublication(message);
  if (composed && composed !== message) {
    const original = link.href;
    url.searchParams.set('text', composed);
    link.href = url.href;
    // The navigation uses the modified link for this click only. Don't leave
    // a stale campaign on a page restored from the back-forward cache.
    setTimeout(() => {
      if (link.href === url.href) link.href = original;
    }, 0);
  }
}
