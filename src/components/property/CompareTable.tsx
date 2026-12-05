import { collectionCopy } from '@/lib/saved-search-copy';
import { X } from 'lucide-react';
import { resolveListingText } from '@/lib/listing-localization';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { t, type Lang, localizedPath } from '@/lib/i18n';
import { readCompare, COMPARE_KEY, clearCompare, writeCompare } from '@/lib/compare';
import { formatListingPrice } from '@/lib/format';
import { formatPublicRef } from '@/lib/reference';
import { typeLabel, transactionLabel } from '@/lib/status';
import type { PublicProperty } from '@/types/property';
import RecallCta from './RecallCta';

interface Props {
  lang: Lang;
}

export default function CompareTable({ lang }: Props) {
  const c = collectionCopy(lang);
  const [differences, setDifferences] = useState(false);
  const [refs, setRefs] = useState<string[]>([]);
  const [data, setData] = useState<PublicProperty[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const entries = readCompare();
    const list = entries.map((e) => e.reference);
    setRefs(list);
    const refresh = () => {
      const e = readCompare();
      setRefs(e.map((x) => x.reference));
    };
    window.addEventListener(`${COMPARE_KEY}:update`, refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(`${COMPARE_KEY}:update`, refresh); window.removeEventListener('storage', refresh); };
  }, []);

  useEffect(() => {
    if (refs.length === 0) {
      setData([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    // Static JSON files are emitted at `/api/property/<ref-lowercase>.json`
    // (see api/property/[ref].json.ts:getStaticPaths). Stored refs preserve
    // their original casing, so we trim + lower-case here before fetching.
    Promise.all(
      refs.map((r) =>
        fetch(`/api/property/${encodeURIComponent(r.trim().toLowerCase())}.json`, { cache: 'no-store', signal: controller.signal }).then((res) =>
          res.ok ? res.json() : null,
        ),
      ),
    )
      .then((list) => {
        if (controller.signal.aborted) return;
        setData(list.filter((p): p is PublicProperty => p !== null));
        setLoading(false);
      })
      .catch(() => { if (!controller.signal.aborted) { setData([]); setLoading(false); } });
    return () => controller.abort();
  }, [refs.join(',')]);

  if (loading) {
    return (
      <div className="grid place-items-center py-16 text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground mb-6">{t('page.compare.empty', lang)}</p>
        <a href={localizedPath('/biens', lang)} className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-primary-foreground font-semibold">
          {t('properties.cta.viewAll', lang)}
        </a>
      </div>
    );
  }

  const rows: Array<[string, (p: PublicProperty) => string]> = [
    [t('compare.row.price', lang), (p) => formatListingPrice(p.price, p.transaction_type, lang)],
    [t('compare.row.city', lang), (p) => p.city],
    [t('estimate.label.quartier', lang), (p) => p.quartier],
    [t('property.facts.surface', lang), (p) => (p.surface > 0 ? `${p.surface} m²` : '—')],
    [t('property.facts.bedrooms', lang), (p) => (p.bedrooms > 0 ? String(p.bedrooms) : '—')],
    [t('compare.row.transaction', lang), (p) => transactionLabel(p.transaction_type, lang)],
    [t('property.facts.type', lang), (p) => typeLabel(p.type, lang)],
    [t('property.detail.commodities', lang), (p) => (p.commodities.length > 0 ? p.commodities.slice(0, 5).join(', ') : '—')],
    [t('compare.row.reference', lang), (p) => formatPublicRef(p.reference)],
  ];

  const visibleRows = !differences || data.length < 2 ? rows : rows.filter(([label, value]) =>
    label !== t('compare.row.reference', lang) && new Set(data.map(value)).size > 1);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        {data.length >= 2 && <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={differences}
          onChange={e => setDifferences(e.target.checked)} />{c.differences}</label>}
        <button type="button" onClick={clearCompare} className="ms-auto min-h-11 text-muted-foreground underline hover:text-terra">{t('compare.clear', lang)}</button>
      </div>
      <div className="relative max-w-full overflow-x-auto rounded-xl border border-clay bg-card" tabIndex={0} role="region" aria-label={t('page.compare.title', lang)}>
        <table className="w-full table-fixed border-collapse text-start" style={{ minWidth: `${5.75 + data.length * 9}rem` }}>
          <caption className="sr-only">{t('page.compare.title', lang)}</caption>
          <colgroup><col className="w-[5.75rem] sm:w-36" />{data.map(p => <col key={p.reference}/>)}</colgroup>
          <thead><tr><td className="sticky start-0 z-10 border-b border-clay bg-card" />
            {data.map(p => { const title = resolveListingText(p, lang).title; return <th key={p.reference} scope="col" className="border-b border-s border-clay p-2 text-start align-top sm:p-4">
              <a href={localizedPath('/biens/' + encodeURIComponent(p.reference.toLowerCase()), lang)} className="block font-serif text-base font-medium text-primary">
                {p.images[0] && <img src={p.images[0]} alt="" width="220" height="130" loading="lazy" className="mb-2 aspect-[16/10] w-full rounded object-cover" />}<span className="line-clamp-3">{title}</span>
              </a><button type="button" aria-label={t('property.compare.remove', lang) + ' · ' + title}
                className="mt-1 grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                onClick={() => writeCompare(readCompare().filter(item => item.reference !== p.reference))}><X className="size-4" /></button>
            </th>; })}
          </tr></thead>
          <tbody>{visibleRows.map(([label, value]) => <tr key={label}>
            <th scope="row" className="sticky start-0 z-10 border-b border-clay bg-card px-2 py-3 text-start text-xs font-semibold sm:px-4 sm:text-sm">{label}</th>
            {data.map(p => <td key={p.reference} className="border-b border-s border-clay p-2 align-top text-sm sm:p-4">{value(p)}</td>)}
          </tr>)}</tbody>
        </table>
        {!visibleRows.length && <p className="p-3 text-sm text-muted-foreground">{c.identical}</p>}
      </div>

      <RecallCta
        lang={lang}
        keyPrefix="page.compare.recall"
        items={data.map((p) => ({ reference: p.reference, title: resolveListingText(p, lang).title }))}
      />
    </div>
  );
}
