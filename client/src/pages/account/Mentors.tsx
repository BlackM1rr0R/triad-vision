import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { HeartHandshake, MapPin } from 'lucide-react';
import { api, errorCode } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesMentors } from '@/i18n/pagesMentors';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/Skeleton';
import { TabPanel, Tabs } from '@/components/ui/Tabs';

registerCopy(pagesMentors);

interface Mentor {
  id: string;
  name: string;
  city: string;
  profession: string;
  bio: string;
  helped: number;
  myRequest: 'PENDING' | 'ACCEPTED' | 'DECLINED' | null;
}
interface Incoming {
  id: string;
  name: string;
  message: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  contact: string | null;
}
interface Outgoing {
  id: string;
  name: string;
  city: string;
  message: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  contact: { kind: string; value: string } | null;
}
interface Me {
  eligible: boolean;
  profile: { city: string; profession: string; bio: string; contactKind: 'PHONE' | 'WHATSAPP' | 'TELEGRAM'; contactValue: string; active: boolean; deactivatedByStaff: boolean; helped: number } | null;
}
type Tab = 'find' | 'requests' | 'mine';
const TONE = { PENDING: 'warning', ACCEPTED: 'success', DECLINED: 'neutral' } as const;
const KEY = ['mentors'] as const;

const useFail = () => {
  const { t } = useTranslation();
  return (e: unknown) => {
    const code = errorCode(e);
    toast.error(t(`mentors.errors.${code}`, { defaultValue: t('mentors.errors.generic') }));
  };
};

const FindTab = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fail = useFail();
  const [city, setCity] = useState('');
  const [profession, setProfession] = useState('');
  const [applied, setApplied] = useState({ city: '', profession: '' });
  const [target, setTarget] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const list = useQuery({
    queryKey: [...KEY, 'list', applied],
    queryFn: async () => (await api.get<{ items: Mentor[] }>('/account/mentors', { params: { city: applied.city || undefined, profession: applied.profession || undefined } })).data.items,
  });
  const send = useMutation({
    mutationFn: async () => api.post(`/account/mentors/${target}/requests`, { message }),
    onSuccess: () => {
      toast.success(t('mentors.form.sent'));
      setTarget(null);
      setMessage('');
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: fail,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setApplied({ city: city.trim(), profession: profession.trim() });
  };
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <Field label={t('mentors.filters.city')} className="min-w-[10rem] flex-1">
          <Input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} />
        </Field>
        <Field label={t('mentors.filters.profession')} className="min-w-[10rem] flex-1">
          <Input value={profession} onChange={(e) => setProfession(e.target.value)} maxLength={120} />
        </Field>
        <Button type="submit" variant="secondary">
          {t('mentors.filters.search')}
        </Button>
      </form>
      {list.isLoading ? (
        <Skeleton className="h-32 rounded-2xl" />
      ) : !list.data?.length ? (
        <p className="text-sm text-muted">{t('mentors.none')}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.data.map((m) => (
            <li key={m.id} className="card rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{m.name}</p>
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <MapPin className="size-3.5" aria-hidden /> {m.city} · {m.profession}
                  </p>
                </div>
                {m.helped > 0 && <Badge tone="success">{t('mentors.helped', { count: m.helped })}</Badge>}
              </div>
              <p className="mt-2 text-sm text-ink">{m.bio}</p>
              <div className="mt-3">
                {m.myRequest ? (
                  <Badge tone={TONE[m.myRequest]}>{m.myRequest === 'PENDING' ? t('mentors.pending') : t(`mentors.status.${m.myRequest}`)}</Badge>
                ) : target === m.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      send.mutate();
                    }}
                    className="space-y-2"
                  >
                    <Field label={t('mentors.form.message')}>
                      <Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={300} rows={3} placeholder={t('mentors.form.messagePh')} />
                    </Field>
                    <p className="text-xs text-muted">{t('mentors.form.privacy')}</p>
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" loading={send.isPending} disabled={message.trim().length < 5}>
                        {t('mentors.form.send')}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setTarget(null)}>
                        {t('mentors.form.cancel')}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button size="sm" onClick={() => setTarget(m.id)}>
                    {t('mentors.request')}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const RequestsTab = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fail = useFail();
  const incoming = useQuery({ queryKey: [...KEY, 'in'], queryFn: async () => (await api.get<{ items: Incoming[] }>('/account/mentors/requests/incoming')).data.items });
  const outgoing = useQuery({ queryKey: [...KEY, 'out'], queryFn: async () => (await api.get<{ items: Outgoing[] }>('/account/mentors/requests/outgoing')).data.items });
  const answer = useMutation({
    mutationFn: async (a: { id: string; action: 'accept' | 'decline' }) => api.post(`/account/mentors/requests/${a.id}/${a.action}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
    onError: fail,
  });
  return (
    <div className="space-y-6">
      <Card title={t('mentors.incomingTitle')}>
        {!incoming.data?.length ? (
          <p className="text-sm text-muted">{t('mentors.noIncoming')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {incoming.data.map((r) => (
              <li key={r.id} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-ink">{r.name}</p>
                  <Badge tone={TONE[r.status]}>{t(`mentors.status.${r.status}`)}</Badge>
                </div>
                <p className="text-sm text-ink">{r.message}</p>
                {r.status === 'PENDING' && (
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" loading={answer.isPending} onClick={() => answer.mutate({ id: r.id, action: 'accept' })}>
                      {t('mentors.accept')}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => answer.mutate({ id: r.id, action: 'decline' })}>
                      {t('mentors.decline')}
                    </Button>
                  </div>
                )}
                {r.contact && <p className="text-sm font-semibold text-ink">{t('mentors.contact', { value: r.contact })}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={t('mentors.outgoingTitle')}>
        {!outgoing.data?.length ? (
          <p className="text-sm text-muted">{t('mentors.noOutgoing')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {outgoing.data.map((r) => (
              <li key={r.id} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-ink">
                    {r.name} <span className="text-xs font-normal text-muted">· {r.city}</span>
                  </p>
                  <Badge tone={TONE[r.status]}>{t(`mentors.status.${r.status}`)}</Badge>
                </div>
                <p className="text-sm text-muted">{r.message}</p>
                {r.contact && <p className="text-sm font-semibold text-ink">{t('mentors.contact', { value: r.contact.value })}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

const MineTab = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fail = useFail();
  const me = useQuery({ queryKey: [...KEY, 'me'], queryFn: async () => (await api.get<Me>('/account/mentors/me')).data });
  const [form, setForm] = useState<{ city: string; profession: string; bio: string; contactKind: 'PHONE' | 'WHATSAPP' | 'TELEGRAM'; contactValue: string; active: boolean } | null>(null);
  const save = useMutation({
    mutationFn: async () => (await api.put<Me>('/account/mentors/me', form)).data,
    onSuccess: (d) => {
      toast.success(t('mentors.profile.saved'));
      qc.setQueryData([...KEY, 'me'], d);
      setForm(null);
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: fail,
  });
  if (!me.data) return <Skeleton className="h-40 rounded-2xl" />;
  const { eligible, profile } = me.data;
  if (!eligible && !profile) return <p className="text-sm text-muted">{t('mentors.profile.notEligible')}</p>;
  const v = form ?? { city: profile?.city ?? '', profession: profile?.profession ?? '', bio: profile?.bio ?? '', contactKind: profile?.contactKind ?? 'WHATSAPP', contactValue: profile?.contactValue ?? '', active: profile?.active ?? true };
  const set = (patch: Partial<typeof v>) => setForm({ ...v, ...patch });
  const filled = v.city.trim() && v.profession.trim() && v.bio.trim() && v.contactValue.trim();
  return (
    <Card title={t('mentors.profile.title')} actions={profile && profile.helped > 0 ? <Badge tone="success">{t('mentors.helped', { count: profile.helped })}</Badge> : undefined}>
      {profile?.deactivatedByStaff && <p className="mb-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg">{t('mentors.profile.deactivated')}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Field label={t('mentors.profile.city')}>
          <Input value={v.city} onChange={(e) => set({ city: e.target.value })} maxLength={80} />
        </Field>
        <Field label={t('mentors.profile.profession')}>
          <Input value={v.profession} onChange={(e) => set({ profession: e.target.value })} maxLength={120} />
        </Field>
        <Field label={t('mentors.profile.bio')} hint={t('mentors.profile.bioCount', { count: v.bio.length })} className="sm:col-span-2">
          <Textarea value={v.bio} onChange={(e) => set({ bio: e.target.value })} maxLength={300} rows={4} />
        </Field>
        <Field label={t('mentors.profile.contactKind')}>
          <Select value={v.contactKind} onChange={(e) => set({ contactKind: e.target.value as typeof v.contactKind })}>
            {(['PHONE', 'WHATSAPP', 'TELEGRAM'] as const).map((k) => (
              <option key={k} value={k}>
                {t(`mentors.profile.kinds.${k}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('mentors.profile.contactValue')} hint={t('mentors.profile.contactNote')}>
          <Input value={v.contactValue} onChange={(e) => set({ contactValue: e.target.value })} maxLength={80} />
        </Field>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="mt-1 size-4" checked={v.active} disabled={!!profile?.deactivatedByStaff} onChange={(e) => set({ active: e.target.checked })} />
          <span>
            <span className="font-medium text-ink">{t('mentors.profile.active')}</span>
            <span className="block text-xs text-muted">{t('mentors.profile.activeHint')}</span>
          </span>
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" loading={save.isPending} disabled={!form || !filled}>
            {t('mentors.profile.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
};

/** /account/mentors — find a mentor, send / answer requests, my own mentor profile (visa approved clients only). */
export default function AccountMentors() {
  const { t } = useTranslation();
  usePageTitle(t('mentors.title'));
  const [tab, setTab] = useState<Tab>('find');
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="type-page-title flex items-center gap-2 text-ink">
          <HeartHandshake className="size-6 text-primary" aria-hidden /> {t('mentors.title')}
        </h1>
        <p className="mt-1 text-sm text-muted">{t('mentors.intro')}</p>
      </header>
      <Tabs
        label={t('mentors.title')}
        idPrefix="mentors"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'find', label: t('mentors.tabs.find') },
          { key: 'requests', label: t('mentors.tabs.requests') },
          { key: 'mine', label: t('mentors.tabs.mine') },
        ]}
      />
      <TabPanel idPrefix="mentors" tabKey={tab}>
        {tab === 'find' ? <FindTab /> : tab === 'requests' ? <RequestsTab /> : <MineTab />}
      </TabPanel>
    </div>
  );
}
