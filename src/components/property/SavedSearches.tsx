import { useEffect, useState } from 'react';
import { BookmarkCheck, BookmarkPlus, ChevronRight, Search, Trash2 } from 'lucide-react';
import { localizedPath, t, type Lang } from '@/lib/i18n';
import { normalizedSearch, readSavedSearches, SAVED_SEARCH_KEY, savedSearchTitle, writeSearchSelection } from '@/lib/saved-searches';
import { collectionCopy } from '@/lib/saved-search-copy';

function useSavedSearches() {
  const [entries, setEntries] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setEntries(readSavedSearches());
    sync();
    window.addEventListener(SAVED_SEARCH_KEY, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(SAVED_SEARCH_KEY, sync); window.removeEventListener('storage', sync); };
  }, []);
  return entries;
}

export function SaveSearchButton({ query, lang }: { query: string; lang: Lang }) {
  const entries = useSavedSearches();
  const [error, setError] = useState(false);
  const value = normalizedSearch(query);
  if (!value) return null;
  const c = collectionCopy(lang);
  const active = entries.includes(value);
  const Icon = active ? BookmarkCheck : BookmarkPlus;
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" aria-pressed={active} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-clay bg-card px-3 text-sm text-primary"
      onClick={() => setError(!writeSearchSelection(active ? readSavedSearches().filter(v => v !== value) : [value, ...readSavedSearches().filter(v => v !== value)]))}>
      <Icon className="size-4" aria-hidden/>{active ? c.saved : c.save}</button>
    {error && <span role="alert" className="text-sm text-terra">{c.unavailable}</span>}
  </div>;
}

export function SavedSearches({ lang }: { lang: Lang }) {
  const entries = useSavedSearches();
  const c = collectionCopy(lang);
  const [error, setError] = useState(false);
  return <section aria-label={c.searches} className="mx-auto max-w-3xl">
    {entries.length > 0 ? <><p className="mb-3 text-sm text-muted-foreground">{c.device}</p><ul className="divide-y divide-clay rounded-xl border border-clay bg-card px-4">
      {entries.map(q => <li key={q} className="flex items-center gap-2 py-1">
        <a href={localizedPath('/biens', lang) + '?' + q} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 text-primary"><Search className="size-4 shrink-0" aria-hidden/><span className="min-w-0 flex-1 break-words">{savedSearchTitle(q, lang)}</span><ChevronRight className="rtl-flip size-4 shrink-0" aria-hidden/></a>
        <button aria-label={c.remove + ' · ' + savedSearchTitle(q, lang)} className="grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground hover:bg-muted" onClick={() => setError(!writeSearchSelection(readSavedSearches().filter(v => v !== q)))}><Trash2 className="size-4" aria-hidden/></button>
      </li>)}</ul></> : <div className="rounded-xl border border-clay bg-card p-5">
      <p>{c.empty}</p><a className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary underline" href={localizedPath('/biens', lang)}>{t('properties.cta.viewAll', lang)}</a></div>}
    {error && <p role="alert">{c.unavailable}</p>}
  </section>;
}
