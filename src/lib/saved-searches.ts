import { t, type Lang } from './i18n';
import { transactionLabel, typeLabel } from './status';

export const SAVED_SEARCH_KEY = 'jammimmo:saved-searches';
const keys = ['q', 'transaction', 'type', 'city', 'priceMin', 'priceMax', 'bedsMin', 'sort'] as const;

export function normalizedSearch(query: string): string {
  const input = new URLSearchParams(query);
  const out = new URLSearchParams();
  for (const key of keys) {
    const value = input.get(key)?.trim();
    if (value) out.set(key, value);
  }
  return [...out.keys()].some(key => key !== 'sort') ? out.toString() : '';
}

export function savedSearchTitle(query: string, lang: Lang): string {
  const params = new URLSearchParams(query);
  const value = (key: string) => params.get(key) || '';
  const transaction = value('transaction');
  const intent = transaction === 'Vente' || transaction === 'Location' || transaction === 'Vente & Location' ? transactionLabel(transaction, lang) : '';
  return [value('q'), intent,
    value('type') && typeLabel(value('type'), lang), value('city'),
    ...(['priceMin','priceMax','bedsMin'] as const).map(key => value(key) && t('listings.filter.' + key, lang) + ' ' + value(key)),
  ].filter(Boolean).join(' · ');
}

export function readSavedSearches(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_SEARCH_KEY) || '[]');
    return Array.isArray(saved) ? [...new Set(saved.filter((v): v is string => typeof v === 'string').map(normalizedSearch).filter(Boolean))] : [];
  } catch { return []; }
}
export function writeSearchSelection(entries: string[]): boolean {
  try {
    localStorage.setItem(SAVED_SEARCH_KEY, JSON.stringify(entries));
    window.dispatchEvent(new Event(SAVED_SEARCH_KEY));
    return true;
  } catch { return false; }
}
