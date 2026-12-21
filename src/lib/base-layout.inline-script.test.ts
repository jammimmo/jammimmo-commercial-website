import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../layouts/BaseLayout.astro', import.meta.url), 'utf8');
const analyticsScript = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(script => script.includes('initClickCapture'));

describe('BaseLayout analytics bootstrap', () => {
  it('calls pageview once in a compiled module, never inside an inert template literal', () => {
    expect(source.match(/trackPageview\(\);/g)).toHaveLength(1);
    expect(source).toMatch(/<script>\s*import \{ trackPageview \}[^<]*trackPageview\(\);\s*<\/script>/);
    expect(source).not.toContain("type: 'pageview'");
  });

  it('bundles both helpers and does not start a replay on an ordinary visit', () => {
    expect(analyticsScript).toContain("import('@/lib/click-capture')");
    expect(analyticsScript).toContain("import('@/lib/replay-recorder')");
    expect(analyticsScript).toContain("sessionStorage.getItem('jamm.analytics.replay') === 'on'");
    expect(analyticsScript).toContain('!optedOut()');
    expect(source).not.toMatch(/analyticsEndpoint\s*&&\s*\(\s*<script>/);
  });

  it('schedules replay through the browser idle callback when available', () => {
    expect(analyticsScript).toContain("if ('requestIdleCallback' in window) window.requestIdleCallback(start);");
  });
});
