import { t, type Lang } from './i18n';
import { resolveListingText } from './listing-localization';
import { SITE } from './site-config';
import { metaDescription } from './format';
import { transactionLabel } from './status';
import type { PublicProperty, TransactionType } from '@/types/property';

// Workflow labels such as “À publier” and claims without a public scope
// such as “Vérifié” must not be presented as an independent appraisal.
const works: Record<Lang, string> = {
  fr: 'Travaux à prévoir', en: 'Needs work', wo: 'Dafa soxla defaraat',
  es: 'Necesita reformas', it: 'Da ristrutturare', ar: 'يحتاج إلى ترميم',
};
export function publicListingTags(tags: string[], lang: Lang): string[] {
  return tags.flatMap(tag => {
    if (tag === '⭐ Premium') return [tag];
    if (tag === '🧱 Travaux à Prévoir') return ['🧱 ' + works[lang]];
    return [];
  });
}

export function listingIntent(transaction: TransactionType) {
  return transaction === 'Location' ? 'rent' : transaction === 'Vente' ? 'sale' : 'both';
}

/** Only a catalogue reference can leave the site. Never forward the URL,
 * query parameters, a management UUID, or free text from the property. */
export function contactWhatsApp(lang: Lang, reference?: string) {
  const publicRef = reference && /^[A-Za-z0-9][A-Za-z0-9_-]{2,99}$/.test(reference)
    && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(reference) ? reference : null;
  const message = publicRef
    ? t('property.detail.whatsappMessage', lang).replace('{ref}', publicRef)
    : t('contact.whatsappMessage', lang);
  return SITE.whatsappUrl + '?text=' + encodeURIComponent(message);
}

/** When no current translation exists, construct a heading from the published
 * facts. Keep the original French narrative accessible separately on the page.
 * An unknown property type is never guessed from text or translated by regex. */
type ListingFacts = Pick<PublicProperty,
  'title' | 'commercial_message' | 'description' | 'translations' | 'type' | 'transaction_type' | 'surface' | 'city' | 'quartier'>;
export function listingPresentation(p: ListingFacts, lang: Lang) {
  const text = resolveListingText(p, lang);
  const fallback = lang !== 'fr' && !text.translated;
  if (!fallback) return { ...text, fallback };
  const typeKey = 'property.type.' + p.type;
  const type = t(typeKey, lang);
  const intent = listingIntent(p.transaction_type);
  const title = [
    type === typeKey ? t('property.transaction.' + intent, lang) : type,
    p.surface > 0 ? p.surface + ' m²' : '',
    p.quartier || p.city,
  ].filter(Boolean).join(' · ');
  return { ...text, title, fallback };
}

export function listingDescription(p: ListingFacts, lang: Lang) {
  const text = listingPresentation(p, lang);
  if (!text.fallback) return metaDescription(text.commercial_message, text.description, text.title);
  const terms = t('property.advice.' + listingIntent(p.transaction_type) + '.terms', lang);
  const transaction = transactionLabel(p.transaction_type, lang);
  const heading = text.title.startsWith(transaction) ? text.title : transaction + ' · ' + text.title;
  return metaDescription(heading + '. ' + terms);
}
