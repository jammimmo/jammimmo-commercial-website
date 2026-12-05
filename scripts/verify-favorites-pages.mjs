import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Astro's i18n fallback routes are resolved during the build. A passing dev
// route alone cannot guarantee Pages will serve the localized favorites island.
for (const lang of ['fr', 'en', 'wo', 'es', 'it', 'ar']) {
  const route = lang === 'fr' ? '/favoris/' : `/${lang}/favoris/`;
  const html = await readFile(new URL(`../dist${route}index.html`, import.meta.url), 'utf8');
  const labels = JSON.parse(await readFile(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'));
  assert.match(html, new RegExp(`<html[^>]*\\blang="${lang}"`), route);
  assert.ok(html.includes(`<title>${labels['page.favorites.title']} — `), `${route} must use its translated title`);
  assert.match(html, /component-url="[^"]*\/FavoritesList\.[^"]+\.js"/, `${route} must hydrate the favorites list`);
}
