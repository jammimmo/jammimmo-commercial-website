import { useState, useSyncExternalStore } from 'react';
import { Minus, Plus, Search } from 'lucide-react';
import { t, type Lang, localizedPath } from '@/lib/i18n';
import PlaceAutocomplete from '@/components/places/PlaceAutocomplete';

interface Props { lang: Lang }

// [value envoyée au filtre /biens (donnée canonique FR : param d'URL + champ Supabase),
// clé i18n du libellé affiché]. Seul le libellé est traduit ; la value reste en français.
const TYPES: Array<[string, string]> = [
  ['Appartement', 'propertyType.appartement'],
  ['Maison', 'propertyType.maison'],
  ['Villa', 'propertyType.villa'],
  ['Terrain', 'propertyType.terrain'],
  ['Magasin', 'propertyType.magasin'],
  ['Bureau', 'propertyType.bureau'],
  ['Hangar', 'propertyType.hangar'],
];
const CITIES = ['Dakar', 'Saly', 'Mbour', 'Thiès', 'Saint-Louis', 'Ziguinchor'];

const TABS: Array<['Vente' | 'Location' | 'Gestion', 'search.tab.vente' | 'search.tab.location' | 'search.tab.gestion']> = [
  ['Vente', 'search.tab.vente'],
  ['Location', 'search.tab.location'],
  ['Gestion', 'search.tab.gestion'],
];

const compactQuery = '(max-width: 1023px)';
const compactViewport = () => window.matchMedia(compactQuery).matches;
function subscribeToViewport(change: () => void) {
  const query = window.matchMedia(compactQuery);
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
}
const serverViewport = () => false;

export default function HeroSearch({ lang }: Props) {
  const compact = useSyncExternalStore(subscribeToViewport, compactViewport, serverViewport);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<'Vente' | 'Location' | 'Gestion'>('Vente');
  // Compact search applies optional criteria only after the visitor chooses them.
  // The full form keeps its visible historical defaults.
  const [chosenType, setType] = useState<string | null>(null);
  const type = chosenType ?? (compact ? '' : 'Appartement');
  const [place, setPlace] = useState('');
  const management = compact && tab === 'Gestion';
  const [chosenRooms, setRooms] = useState<string | null>(null);
  const rooms = chosenRooms ?? (compact ? '' : '1+');
  const [budget, setBudget] = useState('0');

  // Montants FCFA neutres (non traduits) ; seul « Sans limite » est localisé.
  const BUDGETS: Array<[string, string]> = [
    ['20000000', '20 000 000 FCFA'],
    ['50000000', '50 000 000 FCFA'],
    ['100000000', '100 000 000 FCFA'],
    ['250000000', '250 000 000 FCFA'],
    ['0', t('search.budget.unlimited', lang)],
  ];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (tab === 'Gestion') {
      window.location.assign(localizedPath('/contact/?subject=gestion#ecrire-agence', lang));
      return;
    }
    const params = new URLSearchParams();
    params.set('transaction', tab);
    if (type) params.set('type', type);
    const placeQ = place.trim();
    if (placeQ) {
      // Grande ville connue → filtre `city` exact ; sinon (quartier/commune) →
      // recherche texte `q` (qui matche ville ET quartier sur /biens).
      const knownCity = CITIES.find((c) => c.toLowerCase() === placeQ.toLowerCase());
      if (knownCity) params.set('city', knownCity);
      else params.set('q', placeQ);
    }
    // "rooms" select maps to /biens bedsMin filter (e.g. "3+" → 3)
    const beds = parseInt(rooms.replace(/\D/g, ''), 10);
    if (Number.isFinite(beds) && beds > 0) params.set('bedsMin', String(beds));
    if (budget !== '0') params.set('priceMax', budget);
    window.dispatchEvent(new Event('jamm:ga4:search-performed'));
    window.location.assign(`${localizedPath('/biens', lang)}?${params.toString()}`);
  }

  const typeField = (
    <div className="min-w-0">
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5" htmlFor="hs-type">
        {t('search.label.type', lang)}
      </label>
      <select
        id="hs-type"
        value={type}
        onChange={(e) => setType(e.target.value)}
        className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {compact || chosenType === '' ? <option value="">{t('listings.filter.typeLabel', lang)}</option> : null}
        {TYPES.map(([v, k]) => <option key={v} value={v}>{t(k, lang)}</option>)}
      </select>
    </div>
  );

  return (
    <form
      data-chat-keep-clear
      action={localizedPath('/biens', lang)}
      method="get"
      onSubmit={submit}
      className="bg-card/95 text-foreground rounded-3xl px-5 py-[18px] lg:p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)] backdrop-blur self-end"
    >
      <input type="hidden" name="transaction" value={tab} />
      <div className="flex gap-1.5 bg-muted p-1.5 rounded-2xl mb-4 lg:mb-5">
        {TABS.map(([key, tk]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={
              'flex-1 py-2.5 px-3 rounded-xl text-[13.5px] font-semibold transition ' +
              (tab === key ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground')
            }
          >
            {t(tk, lang)}
          </button>
        ))}
      </div>

      <div hidden={management} className={management ? 'hidden' : 'mb-1 grid min-w-0 gap-y-1 lg:mb-4 lg:grid-cols-2 lg:gap-3'}>
        {!compact && <div className="hidden lg:block">{typeField}</div>}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5" htmlFor="hs-city">
            {t('search.label.place', lang)}
          </label>
          <PlaceAutocomplete
            id="hs-city"
            name="q"
            value={place}
            onChange={setPlace}
            placeholder={t('search.placeholder.place', lang)}
            ariaLabel={t('search.label.place', lang)}
            inputClassName="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <button type="button" className="flex min-h-11 items-center justify-between text-start text-sm font-semibold text-primary lg:hidden"
          aria-expanded={expanded} aria-controls="hs-criteria" onClick={() => setExpanded(!expanded)}>
          {t('search.moreFilters', lang)}
          {expanded ? <Minus aria-hidden="true" size={17} /> : <Plus aria-hidden="true" size={17} />}
        </button>
        <div id="hs-criteria" className={expanded ? 'mb-2 grid gap-3 lg:contents' : 'hidden lg:contents'}>
          {compact && typeField}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5" htmlFor="hs-rooms">
              {t('search.label.rooms', lang)}
            </label>
            <select
              id="hs-rooms"
              value={rooms}
              onChange={(e) => setRooms(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {compact || chosenRooms === '' ? <option value="">0+</option> : null}
              <option>1+</option><option>2+</option><option>3+</option><option>4+</option><option>5+</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5" htmlFor="hs-budget">
              {t('search.label.budget', lang)}
            </label>
            <select
              id="hs-budget"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {BUDGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </div>
      </div>

      <button
        type="submit"
        className="w-full inline-flex items-center justify-center gap-2 h-12 rounded-full bg-secondary text-secondary-foreground font-semibold shadow-lg hover:translate-y-[-1px] transition-transform"
      >
        {t(management ? 'contact.subject.manage' : 'search.submit', lang)}
        {!management && <Search aria-hidden="true" className="w-4 h-4" />}
      </button>
    </form>
  );
}
