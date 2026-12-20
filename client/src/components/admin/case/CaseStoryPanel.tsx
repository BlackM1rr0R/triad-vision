import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ExternalLink, EyeOff, Megaphone, ShieldCheck, Undo2 } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { Panel } from '@/components/admin/ui';
import { ImageField } from '@/components/admin/ImageField';
import { VideoUrlField } from '@/components/admin/VideoUrlField';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { toastError } from '@/components/admin/labels';
import { Checkbox } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import { registerCopy } from '@/i18n';
import { pagesCaseStory } from '@/i18n/pagesCaseStory';

registerCopy(pagesCaseStory);

/*
 * Case → Gəlişdən sonra → "Uğur hekayəsi": staff publish a success story with the client's explicit consent
 * (API: server routes/admin/caseStories.ts, rules lib/caseStories/rules.ts). The consent record is stamped
 * with the staff member and time when it is first given or widened; withdrawal takes the story offline at once.
 */

const METHODS = ['WRITTEN', 'EMAIL', 'MESSAGE', 'IN_PERSON'] as const;
const LOCALES = ['az', 'de', 'en', 'ru'] as const;

interface Story {
  status: 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN';
  quote: string;
  locale: string;
  firstName: string;
  lastName: string | null;
  profession: string | null;
  city: string | null;
  monthsToVisa: number | null;
  photoUrl: string | null;
  videoUrl: string | null;
  posterUrl: string | null;
  consentAt: string | null;
  consentMethod: string | null;
  consentVersion: string | null;
  consentQuote: boolean;
  consentPhoto: boolean;
  consentVideo: boolean;
  consentFullName: boolean;
  consentNote: string | null;
  withdrawnAt: string | null;
  publicName: string;
  blockers: string[];
}
interface Payload {
  caseStatus: string;
  consentVersion: string;
  story: Story | null;
  suggestion: { firstName: string; lastName: string; profession: string; city: string | null; monthsToVisa: number | null; locale: string };
}

type Form = {
  quote: string;
  locale: string;
  firstName: string;
  lastName: string;
  profession: string;
  city: string;
  monthsToVisa: string;
  photoUrl: string;
  videoUrl: string;
  posterUrl: string;
  consent: { confirmed: boolean; method: string; quote: boolean; photo: boolean; video: boolean; fullName: boolean; note: string };
};

const toForm = (d: Payload): Form => {
  const s = d.story;
  const g = d.suggestion;
  return {
    quote: s?.quote ?? '',
    locale: s?.locale ?? g.locale,
    firstName: s?.firstName ?? g.firstName,
    lastName: s?.lastName ?? g.lastName ?? '',
    profession: s?.profession ?? g.profession ?? '',
    city: s?.city ?? g.city ?? '',
    monthsToVisa: String(s?.monthsToVisa ?? g.monthsToVisa ?? ''),
    photoUrl: s?.photoUrl ?? '',
    videoUrl: s?.videoUrl ?? '',
    posterUrl: s?.posterUrl ?? '',
    consent: {
      confirmed: false,
      method: s?.consentMethod ?? '',
      quote: s?.consentQuote ?? false,
      photo: s?.consentPhoto ?? false,
      video: s?.consentVideo ?? false,
      fullName: s?.consentFullName ?? false,
      note: s?.consentNote ?? '',
    },
  };
};

export const CaseStoryPanel = ({ caseId }: { caseId: string }) => {
  const { t, i18n } = useTranslation();
  const id = useId();
  const qc = useQueryClient();
  const key = ['admin-case-story', caseId];
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get<Payload>(`/admin/cases/${caseId}/story`)).data });
  const [form, setForm] = useState<Form | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  useEffect(() => {
    if (q.data) setForm(toForm(q.data));
  }, [q.data]);

  const s = (k: string, o?: Record<string, unknown>) => String(t(`adminStory.${k}`, o));
  const onError = (err: unknown) => {
    const code = errorCode(err);
    if (code === 'CONSENT_CONFIRMATION_REQUIRED' || code === 'CONSENT_METHOD_REQUIRED') toast.error(s(`toasts.${code}`));
    else toastError(err);
  };
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const save = useMutation({
    mutationFn: async (f: Form) =>
      (
        await api.put<{ story: Story; wasPublished: boolean }>(`/admin/cases/${caseId}/story`, {
          ...f,
          monthsToVisa: f.monthsToVisa ? Number(f.monthsToVisa) : null,
          consent: { ...f.consent, method: f.consent.method || undefined },
        })
      ).data,
    onSuccess: (r) => {
      toast.success(r.wasPublished && r.story.status !== 'PUBLISHED' ? s('toasts.offline') : s('toasts.saved'));
      void refresh();
    },
    onError,
  });
  const act = useMutation({
    mutationFn: async (what: 'publish' | 'unpublish' | 'withdraw') => (await api.post(`/admin/cases/${caseId}/story/${what}`)).data,
    onSuccess: (_d, what) => {
      toast.success(s(`toasts.${what === 'publish' ? 'published' : what === 'unpublish' ? 'unpublished' : 'withdrawn'}`));
      setConfirmWithdraw(false);
      void refresh();
    },
    onError,
  });

  if (q.isLoading || !form || !q.data) {
    return (
      <Panel title={s('title')} icon={Megaphone}>
        <Spinner />
      </Panel>
    );
  }
  const d = q.data;
  const story = d.story;
  if (d.caseStatus !== 'APPROVED' && !story) return null;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const setConsent = (k: keyof Form['consent'], v: boolean | string) => setForm((f) => (f ? { ...f, consent: { ...f.consent, [k]: v } } : f));
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(i18n.resolvedLanguage === 'az' ? 'en-GB' : i18n.resolvedLanguage, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const busy = save.isPending || act.isPending;
  const field = (k: 'firstName' | 'lastName' | 'profession' | 'city', hint?: string) => (
    <div>
      <label htmlFor={`${id}-${k}`} className="label">
        {s(`fields.${k}`)}
      </label>
      <input id={`${id}-${k}`} className="input" value={form[k]} maxLength={k === 'profession' ? 120 : 80} onChange={(e) => set(k, e.target.value)} aria-describedby={hint ? `${id}-${k}-hint` : undefined} />
      {hint && (
        <p id={`${id}-${k}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );

  return (
    <Panel
      title={s('title')}
      icon={Megaphone}
      actions={
        story && (
          <span className={story.status === 'PUBLISHED' ? 'chip-soft text-success-fg' : 'chip-soft'}>
            {s(`status.${story.status}`)}
          </span>
        )
      }
    >
      <p className="text-sm text-muted">{s('intro')}</p>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(form);
        }}
      >
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-quote`} className="label">
            {s('fields.quote')}
          </label>
          <textarea id={`${id}-quote`} className="input min-h-28" maxLength={1200} value={form.quote} onChange={(e) => set('quote', e.target.value)} aria-describedby={`${id}-quote-hint`} />
          <p id={`${id}-quote-hint`} className="mt-1 text-xs text-muted">
            {s('fields.quoteHint')}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-locale`} className="label">
            {s('fields.locale')}
          </label>
          <select id={`${id}-locale`} className="input" value={form.locale} onChange={(e) => set('locale', e.target.value)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {l.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-months`} className="label">
            {s('fields.months')}
          </label>
          <input id={`${id}-months`} type="number" min={1} max={60} className="input" value={form.monthsToVisa} onChange={(e) => set('monthsToVisa', e.target.value)} aria-describedby={`${id}-months-hint`} />
          {d.suggestion.monthsToVisa != null && (
            <p id={`${id}-months-hint`} className="mt-1 text-xs text-muted">
              {s('fields.monthsHint', { count: d.suggestion.monthsToVisa })}
            </p>
          )}
        </div>
        {field('firstName')}
        {field('lastName', s('fields.lastNameHint'))}
        {field('profession')}
        {field('city')}
        <ImageField label={s('fields.photo')} kind="avatar" value={form.photoUrl} onChange={(v) => set('photoUrl', v)} uploadUrl={`/admin/cases/${caseId}/story/photo`} />
        <div className="space-y-3">
          <VideoUrlField label={s('fields.video')} hint={s('fields.videoHint')} value={form.videoUrl} onChange={(v) => set('videoUrl', v)} />
          {form.videoUrl && <ImageField label={s('fields.poster')} kind="cover" value={form.posterUrl} onChange={(v) => set('posterUrl', v)} uploadUrl={`/admin/cases/${caseId}/story/photo`} />}
        </div>

        <fieldset className="rounded-xl border border-line bg-sunken p-4 sm:col-span-2">
          <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold text-ink">
            <ShieldCheck className="size-4" aria-hidden /> {s('consent.title')}
          </legend>
          <p className="text-xs leading-relaxed text-muted">{s('consent.text', { version: d.consentVersion })}</p>
          {story?.consentAt && !story.withdrawnAt && (
            <p className="mt-2 text-xs font-semibold text-success-fg">
              {s('consent.recorded', { date: fmt(story.consentAt), method: story.consentMethod ? s(`consent.methods.${story.consentMethod}`) : '—', version: story.consentVersion ?? '—' })}
            </p>
          )}
          {story?.withdrawnAt && <p className="mt-2 text-xs font-semibold text-danger-fg">{s('consent.withdrawnAt', { date: fmt(story.withdrawnAt) })}</p>}
          <p className="mt-3 text-sm font-semibold text-ink">{s('consent.scope')}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(['quote', 'photo', 'video', 'fullName'] as const).map((k) => (
              <Checkbox key={k} label={s(`consent.${k}`)} checked={form.consent[k]} onChange={(e) => setConsent(k, e.target.checked)} />
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-method`} className="label">
                {s('consent.method')}
              </label>
              <select id={`${id}-method`} className="input" value={form.consent.method} onChange={(e) => setConsent('method', e.target.value)}>
                <option value="">—</option>
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {s(`consent.methods.${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-note`} className="label">
                {s('consent.note')}
              </label>
              <input id={`${id}-note`} className="input" maxLength={500} value={form.consent.note} onChange={(e) => setForm((f) => (f ? { ...f, consent: { ...f.consent, note: e.target.value } } : f))} />
            </div>
          </div>
          <Checkbox className="mt-3" label={s('consent.confirm')} hint={s('consent.confirmHint')} checked={form.consent.confirmed} onChange={(e) => setConsent('confirmed', e.target.checked)} />
        </fieldset>

        {story && (
          <div className="sm:col-span-2">
            <p className="text-sm text-ink">{s('preview', { name: story.publicName || '—' })}</p>
            {story.blockers.length > 0 && (
              <div className="mt-2 rounded-xl border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg" role="status">
                <p className="font-semibold">{s('blockersTitle')}</p>
                <ul className="mt-1 list-disc pl-5">
                  {story.blockers.map((b) => (
                    <li key={b}>{s(`blockers.${b}`)}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" className="btn-secondary" disabled={busy}>
            {s('actions.save')}
          </button>
          {story && story.status !== 'PUBLISHED' && (
            <button type="button" className="btn-primary" disabled={busy || story.blockers.length > 0} onClick={() => act.mutate('publish')}>
              <Megaphone className="size-4" aria-hidden /> {s('actions.publish')}
            </button>
          )}
          {story?.status === 'PUBLISHED' && (
            <>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => act.mutate('unpublish')}>
                <EyeOff className="size-4" aria-hidden /> {s('actions.unpublish')}
              </button>
              <a href="/stories" target="_blank" rel="noopener" className="btn-ghost">
                <ExternalLink className="size-4" aria-hidden /> {s('actions.view')}
              </a>
            </>
          )}
          {story && story.status !== 'WITHDRAWN' && story.consentAt && (
            <button type="button" className="btn-ghost text-danger-fg" disabled={busy} onClick={() => setConfirmWithdraw(true)}>
              <Undo2 className="size-4" aria-hidden /> {s('actions.withdraw')}
            </button>
          )}
        </div>
      </form>
      <ConfirmDialog
        open={confirmWithdraw}
        onClose={() => setConfirmWithdraw(false)}
        onConfirm={() => act.mutate('withdraw')}
        title={s('actions.withdrawTitle')}
        message={s('actions.withdrawText')}
        confirmLabel={s('actions.withdraw')}
        busy={act.isPending}
      />
    </Panel>
  );
};
