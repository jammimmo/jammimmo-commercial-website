import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { t, type Lang } from '@/lib/i18n';
import { collectionCopy } from '@/lib/saved-search-copy';

export default function ShareProperty({ title, lang }: { title: string; lang: Lang }) {
  const [feedback, setFeedback] = useState<'copied' | 'select' | ''>('');
  const [link, setLink] = useState('');
  const c = collectionCopy(lang);
  async function share() {
    const url = new URL(window.location.pathname, window.location.origin).href;
    setFeedback('');
    if (navigator.share) {
      try { await navigator.share({ title, url }); return; }
      catch (error) { if (error instanceof Error && error.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); setFeedback('copied'); }
    catch { setLink(url); setFeedback('select'); }
  }
  return <div className="relative">
    <button type="button" onClick={share} aria-label={c.share} title={c.share}
      className="grid size-11 place-items-center rounded-full border border-clay bg-card text-primary hover:border-primary">
      {feedback === 'copied' ? <Check className="size-5" /> : <Share2 className="size-5" />}</button>
    {feedback === 'copied' && <span role="status" className="absolute end-0 top-full z-20 rounded bg-card px-2 py-1 text-sm text-foreground shadow">{t('common.copied', lang)}</span>}
    {feedback === 'select' && <label className="absolute end-0 top-full z-20 block w-48 rounded-lg border border-clay bg-card p-2 text-sm shadow">
      {c.copy}<input autoFocus type="text" readOnly onFocus={e => e.target.select()} value={link} className="mt-1 block w-full border p-1" /></label>}
  </div>;
}
