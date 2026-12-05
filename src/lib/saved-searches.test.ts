import { describe, expect, it } from 'vitest';
import { normalizedSearch, savedSearchTitle } from './saved-searches';

describe('public saved searches', () => {
  it('keeps the listing filters and sort, deduplicates equivalent query strings and drops unrelated URL data', () => {
    expect(normalizedSearch('?sort=price_asc&city=Dakar&redirect=other&q=Mermoz')).toBe('q=Mermoz&city=Dakar&sort=price_asc');
    expect(normalizedSearch('q=Mermoz&city=Dakar&sort=price_asc')).toBe(normalizedSearch('sort=price_asc&city=Dakar&q=Mermoz'));
    expect(normalizedSearch('sort=price_asc')).toBe('');
    expect(normalizedSearch('https://example.invalid')).toBe('');
  });
  it('reconstructs the selection with the active language', () => {
    expect(savedSearchTitle('city=Dakar&transaction=Location', 'fr')).toMatch(/Dakar/);
    expect(savedSearchTitle('q=Almadies&priceMax=95000', 'en')).toMatch(/Almadies.*95000/);
  });
});
