import { SaveSearchButton } from './SavedSearches';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, Map as MapIcon, List as ListIcon, ArrowUpDown } from 'lucide-react';
import type { PublicProperty } from '@/types/property';
import MiniCard from './MiniCard';
import ListingsMap from './ListingsMap';
import { t, type Lang } from '@/lib/i18n';
import { MIN_QUERY_CHARS } from '@/lib/places';
import { resolveListingText } from '@/lib/listing-localization';
import { comparePublicPrices, matchesPublicPriceBounds } from '@/lib/public-listing-price';
import PlaceAutocomplete from '@/components/places/PlaceAutocomplete';

type SortKey = 'relevance' | 'price_asc' | 'price_desc' | 'newest';
/** Sort options — labels are looked up via `t()` at render time so they
 *  switch language with the page. The keys themselves never change. */
const SORT_KEYS: Array<{ value: SortKey; labelKey: string }> = [
  { value: 'relevance', labelKey: 'listings.sort.relevance' },
  { value: 'price_asc', labelKey: 'listings.sort.priceAsc' },
  { value: 'price_desc', labelKey: 'listings.sort.priceDesc' },
  { value: 'newest', labelKey: 'listings.sort.newest' },
];

interface Props {
  properties: PublicProperty[];
  cities: string[];
  /** Resolved /biens/<ref> path for each property reference (case+lang correct). */
  hrefByRef: Record<string, string>;
  lang: Lang;
}

type Filters = {
  q: string;
  type: string;
  transaction: string;
  city: string;
  priceMin: number;
  priceMax: number;
  bedsMin: number;
};

const EMPTY: Filters = { q: '', type: '', transaction: '', city: '', priceMin: 0, priceMax: 0, bedsMin: 0 };

// [value canonique (filtre/param/champ Supabase, en FR), clé i18n du libellé].
// Seul le libellé affiché est traduit via t() ; la value reste en français.
const TYPES: Array<[string, string]> = [
  ['Appartement', 'propertyType.appartement'],
  ['Villa', 'propertyType.villa'],
  ['Maison', 'propertyType.maison'],
  ['Terrain', 'propertyType.terrain'],
  ['Magasin', 'propertyType.magasin'],
  ['Bureau', 'propertyType.bureau'],
  ['Hangar', 'propertyType.hangar'],
];

const FCFA = new Intl.NumberFormat('fr-FR');

/**
 * Zillow-style /biens layout.
 *
 *   ┌─ filters bar (sticky-top)     ───────────────────────────┐
 *   ├──────────────────────────────┬──────────────────────────┤
 *   │ scrollable card list (58 %)  │  sticky map (42 %)       │
 *   │                              │                          │
 *   └──────────────────────────────┴──────────────────────────┘
 *
 * Card hover → matching map pin highlights; map pin click → card scrolls
 * into view (and highlights). Filters live in React state so the URL is
 * also kept in sync via window.history.replaceState.
 *
 * Mobile (< lg): cards full-width; a floating "Carte" toggle button opens
 * the map full-screen as an overlay.
 */
export default function ListingsView({ properties, cities, hrefByRef, lang }: Props) {
  const [filters, setFilters] = useState<Filters>(() => readFromUrl());
  const [sort, setSort] = useState<SortKey>(() => {
    if (typeof window === 'undefined') return 'relevance';
    const s = new URLSearchParams(window.location.search).get('sort');
    return (SORT_KEYS.find((x) => x.value === s)?.value ?? 'relevance') as SortKey;
  });
  const [activeRef, setActiveRef] = useState<string | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const cardRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  // ── Filtered + sorted list ─────────────────────────────────
  const filtered = useMemo(() => {
    const result = properties.filter((p) => {
      if (filters.type && p.type !== filters.type) return false;
      // Inclusive of the dual « Vente & Location » listings: a Vente (resp.
      // Location) filter must also match them when no price bound is applied.
      if (filters.transaction) {
        const tt = p.transaction_type;
        const ok =
          filters.transaction === 'Vente'
            ? tt === 'Vente' || tt === 'Vente & Location'
            : filters.transaction === 'Location'
              ? tt === 'Location' || tt === 'Vente & Location'
              : tt === filters.transaction;
        if (!ok) return false;
      }
      if (filters.city && p.city !== filters.city) return false;
      if (!matchesPublicPriceBounds(p, filters.transaction, filters.priceMin, filters.priceMax)) return false;
      if (filters.bedsMin && p.bedrooms < filters.bedsMin) return false;
      // Same site-wide standard as the place autocompletes: only start matching
      // once the query is long enough (a 1–2 char text search isn't meaningful).
      if (filters.q.trim().length >= MIN_QUERY_CHARS) {
        const q = filters.q.toLowerCase();
        if (
          !p.title.toLowerCase().includes(q) &&
          !resolveListingText(p, lang).title.toLowerCase().includes(q) &&
          !p.city.toLowerCase().includes(q) &&
          !(p.quartier?.toLowerCase().includes(q))
        ) return false;
      }
      return true;
    });
    if (sort === 'price_asc' || sort === 'price_desc')
      result.sort((a, b) => comparePublicPrices(a, b, filters.transaction, sort === 'price_asc'));
    else if (sort === 'newest')
      result.sort((a, b) => {
        const da = a.published_at ? Date.parse(a.published_at) : 0;
        const db = b.published_at ? Date.parse(b.published_at) : 0;
        return db - da;
      });
    return result;
  }, [properties, filters, lang, sort]);

  // ── Sync URL when filters change ────────────────────────────
  const filterQuery = useMemo(() => {
    const sp = new URLSearchParams();
    if (filters.q) sp.set('q', filters.q);
    if (filters.type) sp.set('type', filters.type);
    if (filters.transaction) sp.set('transaction', filters.transaction);
    if (filters.city) sp.set('city', filters.city);
    if (filters.priceMin) sp.set('priceMin', String(filters.priceMin));
    if (filters.priceMax) sp.set('priceMax', String(filters.priceMax));
    if (filters.bedsMin) sp.set('bedsMin', String(filters.bedsMin));
    if (sort !== 'relevance') sp.set('sort', sort);
    return sp.toString();
  }, [filters, sort]);
  useEffect(() => {
    window.history.replaceState({}, '', filterQuery ? '?' + filterQuery : window.location.pathname);
  }, [filterQuery]);

  // ── Pin click → scroll card into view + highlight ───────────
  const onPinClick = (ref: string) => {
    setActiveRef(ref);
    const el = cardRefs.current.get(ref);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activeFilterCount = [
    filters.type,
    filters.transaction,
    filters.city,
    filters.priceMin > 0 ? 1 : '',
    filters.priceMax > 0 ? 1 : '',
    filters.bedsMin > 0 ? 1 : '',
  ].filter(Boolean).length;

  return (
    <div className="min-h-[calc(100vh-78px)]">
      {/* ── Filter bar ──────────────────────────────────────────────── */}
      <div className="sticky top-[78px] z-20 bg-card/95 backdrop-blur border-b border-clay">
        <div className="container py-3 sm:py-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="flex-1 min-w-[200px]">
              <PlaceAutocomplete
                id="listings-q"
                value={filters.q}
                onChange={(v) => setFilters((f) => ({ ...f, q: v }))}
                placeholder={t('listings.search.placeholder', lang)}
                ariaLabel={t('listings.search.placeholder', lang)}
                leading={<Search className="w-4 h-4" />}
                inputClassName="w-full h-11 pl-10 pr-3 rounded-full bg-background border border-clay text-[14px] outline-none focus:border-primary transition"
              />
            </div>

            {/* Quick dropdowns — only show on >=md */}
            <div className="hidden md:flex items-center gap-2 flex-wrap">
              <Select
                value={filters.transaction}
                onChange={(v) => setFilters((f) => ({ ...f, transaction: v }))}
                options={[{ value: '', label: t('listings.filter.transactionLabel', lang) }, { value: 'Vente', label: t('common.transaction.sale', lang) }, { value: 'Location', label: t('common.transaction.rental', lang) }]}
              />
              <Select
                value={filters.type}
                onChange={(v) => setFilters((f) => ({ ...f, type: v }))}
                options={[{ value: '', label: t('listings.filter.typeLabel', lang) }, ...TYPES.map(([ty, k]) => ({ value: ty, label: t(k, lang) }))]}
              />
              <Select
                value={filters.city}
                onChange={(v) => setFilters((f) => ({ ...f, city: v }))}
                options={[{ value: '', label: t('listings.filter.cityLabel', lang) }, ...cities.map((c) => ({ value: c, label: c }))]}
              />
            </div>

            {/* More filters */}
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              className={
                'inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-[13px] font-semibold transition ' +
                (activeFilterCount > 0
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background border-clay hover:border-primary')
              }
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {t('listings.filter.button', lang)}
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white/25 text-[11px]">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => setFilters(EMPTY)}
                className="text-[12.5px] text-muted-foreground hover:text-primary underline-offset-4 hover:underline"
              >
                {t('listings.filter.reset', lang)}
              </button>
            )}
          </div>

          {filterQuery && <div className="mt-2"><SaveSearchButton query={filterQuery} lang={lang} /></div>}

          {/* Expanded filter drawer */}
          {filtersOpen && (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-clay">
              <NumberField
                label={t('listings.filter.priceMin', lang)}
                value={filters.priceMin}
                onChange={(v) => setFilters((f) => ({ ...f, priceMin: v }))}
              />
              <NumberField
                label={t('listings.filter.priceMax', lang)}
                value={filters.priceMax}
                onChange={(v) => setFilters((f) => ({ ...f, priceMax: v }))}
              />
              <NumberField
                label={t('listings.filter.bedsMin', lang)}
                value={filters.bedsMin}
                onChange={(v) => setFilters((f) => ({ ...f, bedsMin: v }))}
              />
              <div className="md:hidden flex flex-col gap-2">
                <Select
                  value={filters.transaction}
                  onChange={(v) => setFilters((f) => ({ ...f, transaction: v }))}
                  options={[{ value: '', label: t('listings.filter.transactionLabel', lang) }, { value: 'Vente', label: t('common.transaction.sale', lang) }, { value: 'Location', label: t('common.transaction.rental', lang) }]}
                />
                <Select
                  value={filters.type}
                  onChange={(v) => setFilters((f) => ({ ...f, type: v }))}
                  options={[{ value: '', label: t('listings.filter.typeLabel', lang) }, ...TYPES.map(([ty, k]) => ({ value: ty, label: t(k, lang) }))]}
                />
                <Select
                  value={filters.city}
                  onChange={(v) => setFilters((f) => ({ ...f, city: v }))}
                  options={[{ value: '', label: t('listings.filter.cityLabel', lang) }, ...cities.map((c) => ({ value: c, label: c }))]}
                />
              </div>

              {/* Compteur live + CTA « Voir X résultats » : règle l'audit (filtres
                  sans retour live). Le bouton ferme le panneau pour révéler la liste. */}
              <div className="col-span-2 sm:col-span-4 flex items-center justify-between gap-3 pt-3 mt-1 border-t border-clay/60">
                <span className="text-[13px] text-muted-foreground">
                  <strong className="text-foreground font-semibold">{filtered.length}</strong>{' '}
                  {t('listings.results.count', lang).replace('{count}', '').trim()}
                </span>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  disabled={filtered.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-[13px] shadow-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-secondary hover:text-secondary-foreground transition"
                >
                  {t('listings.filter.seeResults', lang).replace('{count}', String(filtered.length))}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Split view ──────────────────────────────────────────────── */}
      <div className="container py-6 lg:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p className="text-sm text-muted-foreground">
            {/* "{count} bien(s) affiché(s)" template — keep the count strong/bold
                while the rest of the sentence comes from the dictionary. Total
                count is appended outside the template only when filters are
                actually narrowing the list. */}
            <strong className="text-foreground font-semibold">{filtered.length}</strong>{' '}
            {t('listings.results.count', lang).replace('{count}', '').trim()}
            {filtered.length < properties.length && ` / ${properties.length}`}
          </p>
          <label className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
            <ArrowUpDown className="w-3.5 h-3.5" /> {t('listings.sort.label', lang)}&nbsp;
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="px-3.5 py-2.5 rounded-full bg-card border border-clay text-[13px] font-semibold text-foreground outline-none focus:border-primary transition"
            >
              {SORT_KEYS.map((s) => (
                <option key={s.value} value={s.value}>{t(s.labelKey, lang)}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] items-start">
          {/* Cards column */}
          <div>
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-clay bg-card p-10 text-center text-muted-foreground">
                {t('listings.noResults', lang)}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY)}
                    className="text-primary font-semibold underline-offset-4 hover:underline"
                  >
                    {t('listings.filter.resetAll', lang)}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 pb-24 lg:pb-0">
                {filtered.map((p) => (
                  <div
                    key={p.reference}
                    ref={(el) => {
                      cardRefs.current.set(p.reference, el);
                    }}
                  >
                    <MiniCard
                      property={p}
                      href={hrefByRef[p.reference] ?? `/biens/${p.reference.toLowerCase()}`}
                      active={activeRef === p.reference}
                      lang={lang}
                      priceIntent={filters.transaction}
                      onEnter={() => setActiveRef(p.reference)}
                      onLeave={() => setActiveRef((curr) => (curr === p.reference ? null : curr))}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Map column — sticky on lg+, full-screen overlay on mobile */}
          <div className="hidden lg:block lg:sticky lg:top-[170px] rounded-2xl overflow-hidden border border-clay h-[calc(100vh-200px)] min-h-[500px]">
            <ListingsMap
              properties={filtered}
              activeRef={activeRef}
              onPinClick={onPinClick}
              lang={lang}
              priceIntent={filters.transaction}
            />
          </div>
        </div>
      </div>

      {/* Mobile floating "Carte" toggle */}
      <button
        type="button"
        onClick={() => setMobileMapOpen(true)}
        data-chat-obstruction
        className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-primary-foreground font-semibold shadow-lg"
      >
        <MapIcon className="w-4 h-4" /> {t('listings.mapToggle', lang)} ({filtered.length})
      </button>

      {mobileMapOpen && (
        <div className="lg:hidden fixed inset-0 z-[55] bg-background flex flex-col">
          <div className="flex shrink-0 items-center justify-between px-4 py-3 border-b border-clay">
            <span className="font-semibold">
              {t('listings.mapOpenCount', lang).replace('{count}', String(filtered.length))}
            </span>
            <button
              type="button"
              onClick={() => setMobileMapOpen(false)}
              className="inline-flex min-h-11 items-center gap-2 px-3 py-2 rounded-full bg-card border border-clay text-[13px] font-semibold"
            >
              <ListIcon className="w-4 h-4" /> {t('listings.listToggle', lang)}
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <ListingsMap
              properties={filtered}
              activeRef={activeRef}
              lang={lang}
              priceIntent={filters.transaction}
              onPinClick={(ref) => {
                onPinClick(ref);
                setMobileMapOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   Small controlled inputs
   ───────────────────────────────────────────────────────────────────── */

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="px-3 py-2.5 rounded-full bg-background border border-clay text-[13px] font-medium outline-none focus:border-primary transition"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState(value > 0 ? String(value) : '');
  useEffect(() => {
    setDraft(value > 0 ? String(value) : '');
  }, [value]);
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</span>
      <input
        type="text"
        inputMode="numeric"
        value={draft}
        onChange={(e) => {
          const stripped = e.target.value.replace(/\D/g, '');
          setDraft(stripped);
          onChange(Number(stripped) || 0);
        }}
        placeholder="—"
        className="px-3 py-2 rounded-xl bg-background border border-clay text-[14px] outline-none focus:border-primary transition"
      />
    </label>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   URL ↔ filters
   ───────────────────────────────────────────────────────────────────── */

function readFromUrl(): Filters {
  if (typeof window === 'undefined') return EMPTY;
  const sp = new URLSearchParams(window.location.search);
  return {
    q: sp.get('q') ?? '',
    type: sp.get('type') ?? '',
    transaction: sp.get('transaction') ?? '',
    city: sp.get('city') ?? '',
    priceMin: Number(sp.get('priceMin') ?? 0) || 0,
    priceMax: Number(sp.get('priceMax') ?? 0) || 0,
    bedsMin: Number(sp.get('bedsMin') ?? 0) || 0,
  };
}
