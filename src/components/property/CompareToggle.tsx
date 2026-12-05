import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { t, type Lang } from '@/lib/i18n';
import { COMPARE_KEY, MAX_COMPARE, readCompare, writeCompare } from '@/lib/compare';
import { track } from '@/lib/analytics';

interface Props {
  reference: string;
  title: string;
  lang: Lang;
}

export default function CompareToggle({ reference, title, lang }: Props) {
  const [selection, setSelection] = useState<ReturnType<typeof readCompare>>([]);
  const active = selection.some(entry => entry.reference === reference);

  useEffect(() => {
    const onUpdate = () => setSelection(readCompare());
    onUpdate();
    window.addEventListener(COMPARE_KEY + ':update', onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => { window.removeEventListener(COMPARE_KEY + ':update', onUpdate); window.removeEventListener('storage', onUpdate); };
  }, []);

  function toggle() {
    const list = readCompare();
    if (list.some(entry => entry.reference === reference)) {
      writeCompare(list.filter((p) => p.reference !== reference));
      track({ name: 'compare.removed', props: { ref: reference } });
    } else {
      if (list.length >= MAX_COMPARE) return;
      writeCompare([...list, { reference, title }]);
      track({ name: 'compare.added', props: { ref: reference } });
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={active}
      disabled={!active && selection.length >= MAX_COMPARE}
      className={
        'mt-2 min-h-11 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 self-start px-3 py-1.5 rounded-full text-[12px] font-semibold transition ' +
        (active
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground')
      }
    >
      {active ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
      {active ? t('property.compare.remove', lang) : t('property.compare.add', lang)}
    </button>
  );
}
