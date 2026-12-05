import { useEffect, useState } from 'react';
import { ArrowRight, Building2, HeartCrack, Loader2, Scale } from 'lucide-react';
import { t, type Lang, localizedPath } from '@/lib/i18n';
import { FAVORITES_KEY, readFavorites, clearFavorites, type FavoriteEntry } from '@/lib/favorites';
import { COMPARE_KEY, readCompare } from '@/lib/compare';
import { formatListingPrice, formatLocation } from '@/lib/format';
import { resolveListingText } from '@/lib/listing-localization';
import { collectionCopy } from '@/lib/saved-search-copy';
import type { PublicProperty } from '@/types/property';
import { SavedSearches } from './SavedSearches';
import CompareToggle from './CompareToggle';
import FavoriteToggle from './FavoriteToggle';
import RecallCta from './RecallCta';

export default function FavoritesList({ lang }: { lang: Lang }) {
  const c = collectionCopy(lang);
  const [view, setView] = useState<'properties' | 'searches'>('properties');
  return <div>
    <div className="mx-auto mb-6 grid max-w-md grid-cols-2 rounded-xl border border-clay bg-card p-1" role="group" aria-label={t('page.favorites.title', lang)}>
      {(['properties', 'searches'] as const).map(key => <button key={key} onClick={() => setView(key)} type="button" aria-pressed={view === key}
        className="min-h-11 rounded-lg px-2 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground">{c[key]}</button>)}
    </div>
    {view === 'searches' ? <SavedSearches lang={lang} /> : <FavoriteProperties lang={lang} />}
  </div>;
}

function FavoriteProperties({ lang }: { lang: Lang }) {
  const [refs, setRefs] = useState<FavoriteEntry[] | null>(null);
  const [data, setData] = useState<PublicProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [compareCount, setCompareCount] = useState(0);
  const c = collectionCopy(lang);
  useEffect(() => {
    const favorites = () => setRefs(readFavorites().sort((a,b) => b.addedAt.localeCompare(a.addedAt)));
    const compare = () => setCompareCount(readCompare().length);
    const sync = () => { favorites(); compare(); };
    sync();
    window.addEventListener(FAVORITES_KEY + ':update', favorites);
    window.addEventListener(COMPARE_KEY + ':update', compare);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(FAVORITES_KEY + ':update', favorites); window.removeEventListener(COMPARE_KEY + ':update', compare); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => {
    if (!refs) return;
    const controller = new AbortController();
    setLoading(true);
    let failed = false;
    Promise.all(refs.map(async entry => {
      try {
        const response = await fetch('/api/property/' + encodeURIComponent(entry.reference.toLowerCase()) + '.json', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok && response.status !== 404 && response.status !== 410) failed = true;
        return response.ok ? await response.json() as PublicProperty : null;
      } catch { failed = true; return null; }
    })).then(items => {
      if (controller.signal.aborted) return;
      setData(items.filter((item): item is PublicProperty => !!item));
      setLoadError(failed);
      setLoading(false);
    });
    return () => controller.abort();
  }, [refs, attempt]);
  if (loading) return <div role="status" aria-label={t('page.favorites.title', lang)} className="grid place-items-center py-16"><Loader2 className="size-6 motion-safe:animate-spin" /></div>;
  const failureMessage = loadError && <div role="status" className="my-3"><p>{c.loadError}</p><button type="button" className="min-h-11 text-primary underline" onClick={() => setAttempt(n => n + 1)}>{c.retry}</button></div>;
  if (!data.length && loadError) return failureMessage;
  if (!data.length) return <div className="mx-auto max-w-3xl rounded-xl border border-clay bg-card p-6 text-center">
    <HeartCrack className="mx-auto mb-3 size-7 text-muted-foreground" /><h2 className="font-serif text-2xl">{t('page.favorites.empty.title', lang)}</h2>
    <p className="my-3 text-muted-foreground">{t('page.favorites.empty.body', lang)}</p><a href={localizedPath('/biens', lang)} className="inline-flex min-h-11 items-center gap-2 font-bold text-primary">{t('properties.cta.viewAll', lang)}<ArrowRight className="rtl-flip size-4" /></a>
  </div>;
  return <div className="mx-auto max-w-3xl">
    {failureMessage}
    <div className="mb-2 flex items-center justify-between gap-3 text-sm"><p>{t('page.favorites.count', lang).replace('{count}', String(data.length))}</p>
      <button className="min-h-11 text-terra underline" type="button" onClick={() => { if (window.confirm(t('page.favorites.clearConfirm', lang))) clearFavorites(); }}>{t('page.favorites.clear', lang)}</button></div>
    <ul className="divide-y divide-clay rounded-xl border border-clay bg-card px-3">
      {data.map(p => { const text = resolveListingText(p, lang); const link = localizedPath('/biens/' + encodeURIComponent(p.reference.toLowerCase()), lang);
        return <li key={p.reference} className="grid grid-cols-[minmax(74px,28%)_minmax(0,1fr)_44px] items-start gap-3 py-3">
          <a href={link} aria-label={text.title} className="block aspect-square overflow-hidden rounded-lg bg-muted sm:aspect-[4/3]">{p.images[0] ?
            <img width="250" height="240" className="h-full w-full object-cover" src={p.images[0]} alt="" loading="lazy"/> : <Building2 className="m-auto h-full w-7 text-muted-foreground" />}</a>
          <div className="min-w-0"><a href={link} className="block text-foreground"><strong className="line-clamp-2 break-words font-serif text-lg leading-tight">{text.title}</strong>
            <span className="mt-1 block text-sm text-muted-foreground">{formatLocation(p.city, p.quartier)}</span>
            <span className="mt-1 block font-bold text-primary">{formatListingPrice(p.price, p.transaction_type, lang)}</span></a>
            <CompareToggle reference={p.reference} title={text.title} lang={lang} /></div>
          <FavoriteToggle reference={p.reference} title={text.title} lang={lang} variant="toolbar" />
        </li>;
      })}
    </ul>
    <div className="mt-4">
      {compareCount >= 2 ? <a href={localizedPath('/comparer', lang)} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-3 font-semibold text-primary-foreground"><Scale className="size-5" />{c.compare} ({compareCount})</a>
        : <p className="flex items-center gap-2 rounded-xl border border-clay bg-card px-4 py-3 text-sm"><Scale className="size-5 shrink-0 text-primary" />{c.choose}</p>}
    </div>
    <RecallCta lang={lang} keyPrefix="page.favorites.recall" items={data.map(p => ({ reference: p.reference, title: resolveListingText(p, lang).title }))} />
  </div>;
}
