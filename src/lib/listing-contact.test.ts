import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ChatWidget from '@/components/chat/ChatWidget';
import { contactWhatsApp, listingDescription, listingIntent, listingPresentation, publicListingTags } from './listing-contact';
import { LANGS, t } from './i18n';
import { formatListingPrice } from './format';
import { SITE } from './site-config';

const narrative = { title: 'Titre original', description: 'Texte en français', commercial_message: '' };
const property = {
  ...narrative, type: 'Appartement', surface: 80, quartier: 'Quartier A', city: 'Ville B', transaction_type: 'Location',
} as const;

describe('Localized public listings and contact', () => {
  it('keeps repair warnings while excluding internal workflow and vague certification labels', () => {
    expect(publicListingTags(['🌐 À Publier', '✅ Vérifié', '🧱 Travaux à Prévoir', '⭐ Premium'], 'en'))
      .toEqual(['🧱 Needs work', '⭐ Premium']);
  });

  it.each(LANGS)('keeps each language and transaction distinct in %s', lang => {
    const locale = JSON.parse(readFileSync(new URL('../i18n/locales/' + lang + '.json', import.meta.url), 'utf8'));
    for (const [transaction, intent] of [['Location', 'rent'], ['Vente', 'sale'], ['Vente & Location', 'both']] as const) {
      expect(listingIntent(transaction)).toBe(intent);
      for (const part of ['title', 'terms', 1, 2, 3]) {
        expect(locale['property.advice.' + intent + '.' + part]).toBeTruthy();
      }
    }
    expect(new Set(['rent', 'sale', 'both'].map(k => locale['property.advice.' + k + '.title'])).size).toBe(3);
    expect(locale['safety.trust.band']).toBeUndefined();
    expect(formatListingPrice(300000, 'Location', lang)).toContain(locale['property.price.perMonth']);
    expect(formatListingPrice(0, 'Location', lang)).toBe(locale['property.price.onRequest']);
    const url = new URL(contactWhatsApp(lang, 'QA-TEST-002'));
    expect(url.origin + url.pathname).toBe(SITE.whatsappUrl);
    expect(Array.from(url.searchParams.keys())).toEqual(['text']);
    expect(url.searchParams.get('text')).toBe(locale['property.detail.whatsappMessage'].replace('{ref}', 'QA-TEST-002'));
    expect(url.searchParams.get('text')).toContain('QA-TEST-002');
    for (const invalid of ['QA-TEST-002?name=private', 'ea2970cc-784d-4588-938c-cc42b3fb2f26', undefined]) {
      expect(new URL(contactWhatsApp(lang, invalid)).searchParams.get('text')).toBe(locale['contact.whatsappMessage']);
    }
    const html = renderToStaticMarkup(createElement(ChatWidget, { lang }));
    expect(html).toContain(locale['chat.launcher']);
    if (lang !== 'fr') {
      expect(html).toContain(locale['chat.frenchNotice']);
      expect(html).toContain(locale['chat.continueFrench']);
      expect(html).toContain('/' + lang + '/contact#ecrire-agence');
      expect(html).not.toContain('Assistant automatisé');
    } else expect(html).toContain('Assistant automatisé');
  });

  it('renders a local factual heading without fabricating a translation or replacing a real one', () => {
    for (const lang of ['en', 'wo'] as const) {
      const mirrored = { ...property, translations: { [lang]: narrative } };
      const text = listingPresentation(mirrored, lang);
      expect(text).toMatchObject({ fallback: true, translated: false, description: narrative.description });
      expect(text.title).toBe(t('property.type.Appartement', lang) + ' · 80 m² · Quartier A');
      expect(listingDescription(mirrored, lang)).toContain(t('property.advice.rent.terms', lang));
      expect(listingDescription(mirrored, lang)).not.toContain(narrative.description);
      expect(listingPresentation({ ...property, type: 'Non traduit' }, lang).title).toContain(t('property.transaction.rent', lang));
    }
    expect(listingPresentation(property, 'fr').title).toBe(narrative.title);
    const translation = { title: 'Translated title', description: 'Translated description', commercial_message: '' };
    const translated = { ...property, translations: { en: translation } };
    expect(listingPresentation(translated, 'en')).toMatchObject({ ...translation, fallback: false, translated: true });
    expect(listingDescription(translated, 'en')).toBe(translation.description);
  });
});
