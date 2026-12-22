import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronDown, MessageCircle, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { hasMinRole } from '@/lib/types';
import { registerCopy } from '@/i18n';
import { pagesStaffCare } from '@/i18n/pagesStaffCare';
import { Spinner } from '@/components/ui/Spinner';
import { toastError } from '@/components/admin/labels';
import { Panel } from '@/components/admin/ui';

registerCopy(pagesStaffCare);

type Kind = 'MISSING_DOCS' | 'APPOINTMENT_EMBASSY' | 'GERMAN_EXAM' | 'BOOKING' | 'INTERVIEW';
type Choice = { name: string; lang: string };
type Settings = Record<Kind, Choice>;
interface WaTemplatesResponse {
  settings: Settings;
  kinds: Kind[];
  vars: Record<Kind, string[]>;
  suggested: Record<Kind, { name: string; category: string; body: Record<'az' | 'de' | 'ru' | 'en', string> }>;
}

const KEY = ['admin-messaging-wa-templates'] as const;
const NAME = /^[a-z0-9_]{1,512}$/;
const LANG = /^[a-z]{2,3}(_[A-Z]{2})?$/;
const valid = (c: Choice) => (c.name === '' || NAME.test(c.name)) && (c.lang === '' || LANG.test(c.lang));

/**
 * Admin → Messaging → Providers: the approved WhatsApp template (name + language) per reminder kind
 * (server lib/messaging/waTemplates.ts), and the list of templates the owner must create in Meta. ADMIN+ may edit.
 */
export const WaTemplatesPanel = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = hasMinRole(user?.role, 'ADMIN');
  const { data } = useQuery({ queryKey: KEY, queryFn: async () => (await api.get<WaTemplatesResponse>('/admin/messaging/wa-templates')).data });
  const [draft, setDraft] = useState<Settings | null>(null);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (data) setDraft(data.settings);
  }, [data]);
  const save = useMutation({
    mutationFn: async (body: Settings) => (await api.put<{ settings: Settings }>('/admin/messaging/wa-templates', body)).data.settings,
    onSuccess: (settings) => {
      qc.setQueryData<WaTemplatesResponse>(KEY, (old) => (old ? { ...old, settings } : old));
      toast.success(t('scare.wa.saved'));
    },
    onError: (err) => toastError(err),
  });
  if (!data || !draft) return null;
  const k = 'scare.wa';
  const allValid = data.kinds.every((kind) => valid(draft[kind]));
  const varList = (kind: Kind) => data.vars[kind].map((v, i) => `{{${i + 1}}} ${t(`${k}.var.${v}`)}`).join(' · ');

  return (
    <Panel title={t(`${k}.title`)} icon={MessageCircle}>
      <p className="mb-4 text-xs leading-relaxed text-muted">{t(`${k}.hint`)}</p>
      <fieldset disabled={!canEdit || save.isPending} className="space-y-3">
        {data.kinds.map((kind) => (
          <div key={kind} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[12rem_1fr_9rem] sm:items-start">
            <div>
              <p className="text-sm font-semibold text-ink">{t(`${k}.kind.${kind}`)}</p>
              <p className="mt-0.5 text-[11px] text-muted">{varList(kind)}</p>
            </div>
            <input
              className="input font-mono text-sm"
              value={draft[kind].name}
              placeholder={data.suggested[kind].name}
              aria-label={`${t(`${k}.kind.${kind}`)}: ${t(`${k}.name`)}`}
              onChange={(e) => setDraft({ ...draft, [kind]: { ...draft[kind], name: e.target.value.trim() } })}
            />
            <input
              className="input font-mono text-sm"
              value={draft[kind].lang}
              placeholder="az / de / en / ru"
              title={t(`${k}.langAuto`)}
              aria-label={`${t(`${k}.kind.${kind}`)}: ${t(`${k}.lang`)}`}
              onChange={(e) => setDraft({ ...draft, [kind]: { ...draft[kind], lang: e.target.value.trim() } })}
            />
          </div>
        ))}
        <p className="text-[11px] text-muted">
          {t(`${k}.lang`)}: {t(`${k}.langAuto`)}
        </p>
        {!allValid && <p className="text-xs text-danger-fg">{t(`${k}.invalid`)}</p>}
        {canEdit && (
          <button type="button" className="btn-primary btn-sm" disabled={!allValid || save.isPending} onClick={() => save.mutate(draft)}>
            {save.isPending ? <Spinner className="size-3.5" /> : <Save className="size-3.5" aria-hidden />} {t(`${k}.save`)}
          </button>
        )}
      </fieldset>

      <div className="mt-5 border-t border-line pt-4">
        <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-link" aria-expanded={help} onClick={() => setHelp((v) => !v)}>
          <ChevronDown className={`size-4 transition-transform ${help ? 'rotate-180' : ''}`} aria-hidden /> {t(`${k}.help`)}
        </button>
        {help && (
          <div className="mt-3 space-y-3">
            <p className="text-xs leading-relaxed text-muted">{t(`${k}.helpIntro`)}</p>
            {data.kinds.map((kind) => (
              <div key={kind} className="rounded-xl bg-sunken p-3 text-xs">
                <p className="font-semibold text-ink">
                  {t(`${k}.kind.${kind}`)} · {t(`${k}.suggested`)}: <span className="code-id">{data.suggested[kind].name}</span> · {data.suggested[kind].category}
                </p>
                <dl className="mt-2 space-y-1">
                  {(['az', 'de', 'ru', 'en'] as const).map((l) => (
                    <div key={l} className="flex gap-2">
                      <dt className="w-6 shrink-0 font-mono text-muted uppercase">{l}</dt>
                      <dd className="text-ink/85">{data.suggested[kind].body[l]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
};
