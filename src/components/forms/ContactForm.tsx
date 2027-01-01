import { withPublication } from '@/lib/pilot-attribution';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, ArrowRight, Check } from 'lucide-react';
import { localizedPath, t, type Lang } from '@/lib/i18n';
import { isValidLeadPhone } from '@/lib/lead-validation';
import { track } from '@/lib/analytics';
import { QualificationEntry } from './PublicQualificationForm';

interface Props {
  lang: Lang;
  /** @deprecated Kept for old callers. Never transmit this internal ID. */
  propertyId?: string;
  propertyReference?: string;
  compact?: boolean;
}

function contactMessage({ subject, message }: {subject?: string; message?: string}): string {
  return [subject ? '[' + subject + ']' : '', message || ''].filter(Boolean).join('\n\n');
}

const makeSchema = (lang: Lang) =>
  z.object({
    first_name: z.string().trim().min(1, t('form.validation.fullName', lang)).max(99, t('form.validation.fullName', lang)),
    last_name: z.string().trim().min(1, t('form.validation.fullName', lang)).max(99, t('form.validation.fullName', lang)),
    phone: z.string().trim().refine(isValidLeadPhone, t('form.validation.phone', lang)),
    email: z.string().trim().max(200, t('form.validation.email', lang)).email(t('form.validation.email', lang)).optional().or(z.literal('')),
    subject: z.string().max(200).optional(),
    message: z.string().max(2000, t('form.validation.message', lang)).optional(),
  }).refine(values => contactMessage(values).length <= 2000, {
    message: t('form.validation.message', lang), path: ['message'],
  });

type FormValues = z.infer<ReturnType<typeof makeSchema>>;

function LegacyContactForm({ lang, propertyReference, compact = false, inactive }: Props & { inactive: boolean }) {
  const [submitState, setSubmitState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const {
    register,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(makeSchema(lang)) });

  // This island is prerendered. Apply a known CTA once the controls mount.
  // Never copy arbitrary query text, or overwrite a choice made before hydration.
  useEffect(() => {
    if (propertyReference || getValues('subject')) return;
    const contactPath = localizedPath('/contact', lang);
    if (window.location.pathname.replace(/\/$/, '') !== contactPath) return;
    const values = new URLSearchParams(window.location.search).getAll('subject');
    if (values.length !== 1) return;
    switch (values[0]) {
      case 'gestion': setValue('subject', 'Mettre en gestion'); break;
      case 'confier': setValue('subject', 'Confier mon bien'); break;
      case 'estimation': setValue('subject', 'Demander une estimation'); break;
      case 'partenariat': setValue('subject', 'Partenariat'); break;
    }
  }, [lang, propertyReference, getValues, setValue]);

  async function onSubmit(values: FormValues) {
    if (inactive) return;
    setSubmitState('sending');
    try {
      const fullName = `${values.first_name} ${values.last_name}`.trim();
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          phone: values.phone.trim(),
          email: values.email || undefined,
          message: withPublication(contactMessage(values)),
          property_reference: propertyReference,
        }),
      });
      if (res.status !== 201 || (await res.json()).ok !== true) throw new Error('Lead not acknowledged');
      setSubmitState('ok');
      window.dispatchEvent(new Event('jamm:ga4:lead-confirmed'));
      track({
        name: 'lead.form.submitted',
        props: {
          subject: propertyReference ? 'property' : 'contact',
          hasMessage: !!values.message,
          fromProperty: !!propertyReference,
        },
      });
      // Force-record this session's replay (every conversion is worth watching).
      void import('@/lib/replay-recorder').then((m) => m.forceReplay()).catch(() => {});
    } catch {
      setSubmitState('error');
    }
  }

  if (submitState === 'ok') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-emerald/10 border border-emerald/30 text-emerald rounded-2xl p-6 text-center"
      >
        <Check className="w-8 h-8 mx-auto mb-2" aria-hidden="true" />
        <p className="font-semibold">{t('form.success', lang)}</p>
      </div>
    );
  }

  return (
    <form data-jamm-ga4-form
      onSubmit={handleSubmit(onSubmit)}
      data-clarity-mask="true"
      noValidate
      className={
        'rr-block bg-background text-foreground rounded-3xl shadow-xl ' +
        (compact ? 'p-6' : 'p-7 sm:p-9')
      }
    >
      <h3 className="font-serif text-2xl mb-1">{t('form.title', lang)}</h3>
      <p className="text-muted-foreground text-sm mb-6">{t('form.subtitle', lang)}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="first_name" className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            {t('form.firstName', lang)}
          </label>
          <input
            id="first_name"
            {...register('first_name')}
            autoComplete="given-name" required
            placeholder="Aïcha"
            aria-invalid={!!errors.first_name}
            aria-describedby={errors.first_name ? 'first_name-err' : undefined}
            className="w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:border-terra"
          />
          {errors.first_name && (
            <p id="first_name-err" role="alert" className="text-terra text-xs mt-1">
              {errors.first_name.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="last_name" className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            {t('form.lastName', lang)}
          </label>
          <input
            id="last_name"
            {...register('last_name')}
            autoComplete="family-name" required
            placeholder="Diop"
            aria-invalid={!!errors.last_name}
            aria-describedby={errors.last_name ? 'last_name-err' : undefined}
            className="w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:border-terra"
          />
          {errors.last_name && (
            <p id="last_name-err" role="alert" className="text-terra text-xs mt-1">
              {errors.last_name.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="phone" className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            {t('form.phone', lang)}
          </label>
          <input
            id="phone"
            type="tel"
            {...register('phone')}
            autoComplete="tel"
            placeholder="+221 …"
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'phone-err' : undefined}
            required
            className="w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:border-terra"
          />
          {errors.phone && (
            <p id="phone-err" role="alert" className="text-terra text-xs mt-1">
              {errors.phone.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="email" className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            {t('form.email', lang)}
          </label>
          <input
            id="email"
            type="email"
            {...register('email')}
            autoComplete="email"
            placeholder="name@example.com"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-err' : undefined}
            className="w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring aria-[invalid=true]:border-terra"
          />
          {errors.email && (
            <p id="email-err" role="alert" className="text-terra text-xs mt-1">
              {errors.email.message}
            </p>
          )}
        </div>

        {!propertyReference && (
          <div className="sm:col-span-2">
            <label htmlFor="subject" className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              {t('form.subject', lang)}
            </label>
            <select
              id="subject"
              {...register('subject')}
              className="w-full h-11 px-3.5 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">—</option>
              <option value="Acheter un bien">{t('contact.subject.buy', lang)}</option>
              <option value="Vendre un bien">{t('contact.subject.sell', lang)}</option>
              <option value="Louer un bien">{t('contact.subject.rent', lang)}</option>
              <option value="Confier mon bien">{t('owner.cta.entrust', lang)}</option>
              <option value="Demander une estimation">{t('owner.cta.primary', lang)}</option>
              <option value="Partenariat">{t('partner.cta.primary', lang)}</option>
              <option value="Mettre en gestion">{t('contact.subject.manage', lang)}</option>
              <option value="Conseil / accompagnement">{t('contact.subject.advice', lang)}</option>
            </select>
          </div>
        )}

        <div className="sm:col-span-2">
          <label htmlFor="message" className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            {t('form.message', lang)}
          </label>
          <textarea
            id="message"
            {...register('message')}
            placeholder={t('form.messagePlaceholder', lang)}
            rows={4}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? 'message-err' : undefined}
            className="w-full px-3.5 py-3 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-vertical aria-[invalid=true]:border-terra"
          />
          {errors.message && (
            <p id="message-err" role="alert" className="text-terra text-xs mt-1">
              {errors.message.message}
            </p>
          )}
        </div>
      </div>

      {submitState === 'error' && (
        <p role="alert" aria-live="assertive" className="mt-3 text-terra text-sm">
          {t('form.error', lang)}
        </p>
      )}

      <button
        type="submit"
        disabled={inactive || isSubmitting || submitState === 'sending'}
        className="mt-5 w-full inline-flex items-center justify-center gap-2 h-12 px-7 rounded-full bg-secondary text-secondary-foreground font-semibold text-[15px] shadow-lg disabled:opacity-50 hover:translate-y-[-1px] transition-transform"
      >
        {submitState === 'sending' ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            ...
          </>
        ) : (
          <>
            {t('form.submit', lang)}
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>
    </form>
  );
}

/** Both forms retain their drafts when switching; qualification is optional. */
export default function ContactForm(props: Props) {
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const legacyInactive = expanded || pending;
  return <>
    <div hidden={legacyInactive}><LegacyContactForm {...props} inactive={legacyInactive} /></div>
    <QualificationEntry lang={props.lang} propertyReference={props.propertyReference} onOpenChange={setExpanded} onPendingChange={setPending} />
  </>;
}
