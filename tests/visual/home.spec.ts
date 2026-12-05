import { test, expect, waitForLoaded } from './_helpers';

/**
 * Home `/` — ABOVE-THE-FOLD ONLY.
 *
 * The hero search hydrates on load and reads no listing data. We do not
 * full-page snapshot `/` because FeaturedListings below the fold reads
 * listPublicProperties() — empty locally but populated in prod ⇒ flaky.
 *
 * Non-deterministic zones neutralised:
 *  - `#hero-stars`: 60 <i> dots placed with Math.random() at runtime. It is an
 *    `absolute inset-0` full-bleed layer, so we hide it via CSS (display:none in
 *    waitForLoaded -> hideHeroStars) rather than masking it — a Playwright mask
 *    on it would blank the entire above-the-fold view.
 *
 * On iPhone 12 (coarse pointer) the hero parallax JS is skipped by the
 * component, and reducedMotion:'reduce' (config) disables it on desktop too,
 * so the hero geometry is static. animations:'disabled' freezes twinkle /
 * sun-rings / the scroll-cue.
 */
test.describe('home / hero above-the-fold', () => {
  test('loads and matches viewport (hero) snapshot', async ({ page }) => {
    await page.goto('/');

    // (a) LOADING assertion: hero h1 + primary CTA visible, fonts + idle.
    const heroH1 = page.locator('header#top h1');
    await expect(heroH1).toBeVisible();
    await expect(page.locator('header#top button[type="submit"]')).toBeVisible();
    await waitForLoaded(page, 'header#top h1');
    await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });

    // (b) Visual snapshot — VIEWPORT only (above-the-fold). Stars CSS-hidden.
    await expect(page).toHaveScreenshot('home-hero-fr.png', {
      fullPage: false,
    });
  });

  test('hero region snapshot (scoped to header#top)', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('header#top');
    await expect(hero.locator('h1')).toBeVisible();
    await waitForLoaded(page, 'header#top h1');
    await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });

    await expect(hero).toHaveScreenshot('home-hero-region-fr.png');
  });
});

test('compact search preserves chosen filters and starts unrestricted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const hero = page.locator('header#top');
  const place = hero.locator('astro-island:not([ssr]) #hs-city');
  const more = hero.getByRole('button', { name: 'Plus de critères' });
  const search = hero.getByRole('button', { name: 'Rechercher un bien' });
  await expect(place).toBeVisible();
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(search).toBeInViewport({ ratio: 1 });
  }
  await expect(hero.locator('#hs-type')).toBeHidden();
  await place.fill('Almadies');
  await place.press('Escape');
  await search.click();
  await expect(page).toHaveURL(/\/biens\?transaction=Vente&q=Almadies$/);

  await page.goBack();
  await expect(place).toBeVisible();
  await hero.getByRole('button', { name: 'Louer' }).click();
  await place.fill('Dakar');
  await place.press('Escape');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await hero.locator('#hs-type').selectOption('Villa');
  await hero.locator('#hs-rooms').selectOption('3+');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await search.click();
  await expect(page).toHaveURL(/\/biens\?transaction=Location&type=Villa&city=Dakar&bedsMin=3$/);
});
