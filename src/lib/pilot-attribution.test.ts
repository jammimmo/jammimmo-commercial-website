// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberPublication, withPublication, prepareWhatsApp, pilotLabel } from './pilot-attribution';
import { trackPageview } from './analytics';
import { SITE } from './site-config';

const id = 'JAMM-S01-A-FB-FR';
function land(query: string) {
  window.history.replaceState({}, '', '/en/contact/' + query);
  rememberPublication();
}

beforeEach(() => {
  window.sessionStorage.clear();
  document.body.innerHTML = '';
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.sessionStorage.clear();
  document.body.innerHTML = '';
});

describe('public campaign reference', () => {
  it('recognizes exactly 72 scheduled labels and ignores mismatched or private values', () => {
    const ids: string[] = [];
    for (let w = 1; w <= 6; w++) for (const t of 'ABC') for (const n of ['FB', 'IG', 'YT', 'TT']) for (const l of ['FR', 'WO', 'EN']) {
      const value = 'JAMM-S0' + w + '-' + t + '-' + n + '-' + l;
      if (pilotLabel(value)) ids.push(value);
    }
    expect(ids).toHaveLength(72);
    expect(ids).toContain(id);
    expect(ids).not.toContain('JAMM-S01-A-FB-EN');
    for (const invalid of [id + '\n', 'a@b.com', id + ' extra', 'JAMM-S07-A-FB-FR', '221769999999', null]) expect(pilotLabel(invalid)).toBeUndefined();
  });

  it('carries only the public code across pages for 30 minutes without truncation', () => {
    land('?utm_campaign=' + id + '&name=private');
    land('');
    expect(withPublication('Hello')).toBe('Hello\n\n[' + id + ']');
    expect(withPublication(withPublication('Hello'))).toBe(withPublication('Hello'));
    expect(withPublication('x'.repeat(2000))).toBe('x'.repeat(2000));
    expect(JSON.stringify(sessionStorage)).not.toContain('private');
    vi.advanceTimersByTime(1800000);
    expect(withPublication('Hello')).toBe('Hello');
  });

  it('clears the old reference on another or ambiguous campaign', () => {
    for (const q of ['?utm_campaign=email%40example.org', '?utm_campaign=' + id + '&utm_campaign=' + id, '?utm_source=another']) {
      land('?utm_campaign=' + id);
      expect(withPublication(undefined)).toBe('[' + id + ']');
      land(q);
      expect(withPublication(undefined)).toBeUndefined();
    }
  });

  it('prefers a new campaign even if storage writes fail and expires it', () => {
    land('?utm_campaign=' + id);
    const blocked = vi.spyOn(window.sessionStorage, 'setItem').mockImplementation(() => { throw new Error('Quota'); });
    try {
      land('?utm_campaign=JAMM-S01-A-IG-WO');
      expect(withPublication(undefined)).toBe('[JAMM-S01-A-IG-WO]');
      vi.advanceTimersByTime(1800000);
      expect(withPublication(undefined)).toBeUndefined();
    } finally {
      blocked.mockRestore();
      land('?utm_source=other');
    }
  });

  it('preserves the property text on approved links and excludes chat and other numbers', () => {
    land('?utm_campaign=' + id);
    const link = document.createElement('a');
    link.href = SITE.whatsappUrl + '?text=Property%200038';
    link.innerHTML = '<span>Go</span>';
    link.addEventListener('click', e => { e.preventDefault(); prepareWhatsApp(e); });
    document.body.appendChild(link);
    const tap = () => link.querySelector('span')!.click();
    link.setAttribute('data-chat-private', '');
    tap();
    expect(link.href).not.toContain(id);
    link.removeAttribute('data-chat-private');
    tap(); tap();
    expect(new URL(link.href).searchParams.get('text')).toBe('Property 0038\n\n[' + id + ']');
    vi.advanceTimersByTime(1800000);
    tap();
    expect(new URL(link.href).searchParams.get('text')).toBe('Property 0038');
    land('?utm_campaign=' + id);
    link.href = SITE.whatsappUrl + '99';
    tap();
    expect(link.href).not.toContain(id);
  });
});

describe('pageview transport', () => {
  it('sends one anonymous keepalive request with no raw search or private tags', () => {
    vi.stubEnv('PUBLIC_ANALYTICS_ENDPOINT', 'https://example.org/');
    const send = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', send);
    land('?utm_campaign=' + id + '&utm_source=facebook&utm_medium=221769999999&email=private');
    trackPageview();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('https://example.org/api/analytics/track', expect.objectContaining({credentials:'omit', keepalive:true, method:'POST'}));
    const body = JSON.parse(send.mock.calls[0][1].body);
    expect(body).toMatchObject({type:'pageview', page_path:'/en/contact/', utm_campaign:id, utm_source:'facebook'});
    expect(body.utm_medium).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('private');
  });
  it('ignores measurement and campaign attribution on an explicit opt-out', () => {
    vi.stubEnv('PUBLIC_ANALYTICS_ENDPOINT', 'https://example.org');
    const send = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', send);
    for (const setting of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) {
      vi.stubGlobal('navigator', setting);
      land('?utm_campaign=' + id);
      trackPageview();
      expect(withPublication('Hello')).toBe('Hello');
      expect(send).not.toHaveBeenCalled();
      expect(window.sessionStorage.length).toBe(0);
    }
  });

  it('does not post or allocate a session if measurement is disabled', () => {
    vi.stubEnv('PUBLIC_ANALYTICS_ENDPOINT', '');
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    trackPageview();
    expect(send).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });
});
