import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANGS, t } from './i18n';
import { SITE, MAPS_DIRECTIONS_URI } from './site-config';

describe('Public agency identity', () => {
  it('links the agency profiles, keeping the public Facebook URL separate from the API page ID', () => {
    expect(SITE.socials).toMatchObject({
      facebook: 'https://www.facebook.com/profile.php?id=61593917523348',
      instagram: 'https://www.instagram.com/jamm.immo/',
      linkedin: 'https://www.linkedin.com/company/jamm-immo/',
      youtube: 'https://www.youtube.com/@Jamm.immo221',
    });
    for (const component of ['Header', 'Footer']) {
      const markup = readFileSync(new URL(`../components/layout/${component}.astro`, import.meta.url), 'utf8');
      for (const profile of Object.keys(SITE.socials)) expect(markup).toContain(`href={SITE.socials.${profile}}`);
    }
  });

  it('keeps the registration and publication contact without presenting placeholder credentials', () => {
    const legal = readFileSync(new URL('../pages/mentions-legales.astro', import.meta.url), 'utf8');
    expect(legal).toMatch(/NINEA/);
    expect(legal).toMatch(/direction de la publication/i);
    expect(legal).toContain('href={MAILTO_URI}');
    expect(legal).not.toMatch(/à préciser|SN-DKR-2018-B-XXXX/i);
    const destination = new URL(MAPS_DIRECTIONS_URI).searchParams.get('destination');
    expect(destination).toContain(SITE.address.street);
  });

  it.each(LANGS)('offers localised agency details without unsubstantiated claims in %s', (lang) => {
    const text = readFileSync(new URL(`../i18n/locales/${lang}.json`, import.meta.url), 'utf8');
    const words = JSON.parse(text) as Record<string, string>;
    expect(text).not.toMatch(/SN-DKR-2018-B-XXXX|\+320|320\+|98%|14 (?:ans|years|años|anni|at|سنة)|Ñeenti luwekat/);
    for (const key of ['why.office', 'why.remoteGuide', 'footer.hours', 'footer.copy', 'faq.a3', 'geo.faq.generic.a']) {
      expect(words[key]?.trim()).toBeTruthy();
      expect(t(key, lang)).toBe(words[key]);
    }
    expect(words['contact.info.agencyValue']).toContain('RC 24');
    expect(words['contact.info.phoneValue']).toBe(SITE.phoneDisplay);
    expect(words['contact.info.emailValue']).toBe(SITE.email);
    expect(words['faq.a3']).toBe(words['geo.faq.generic.a']);
  });
});
