import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesMentors } from '@/i18n/pagesMentors';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';

registerCopy(pagesMentors);

/** Admin → Mentorlar (/admin/mentors): mentor profiles and requests; deactivate with a reason. No contact details. */
interface Mentor {
  id: string;
  name: string;
  city: string;
  profession: string;
  active: boolean;
  deactivatedReason: string | null;
  requests: number;
  helped: number;
}
interface Request {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  message: string;
  createdAt: string;
  mentor: string;
  mentee: string;
}
const TONE = { PENDING: 'warning', ACCEPTED: 'success', DECLINED: 'neutral' } as const;

const AdminMentors = () => {
  const { t, i18n } = useTranslation();
  usePageTitle(t('adminMentors.title'));
  const qc = useQueryClient();
  const [target, setTarget] = useState<Mentor | null>(null);
  const [reason, setReason] = useState('');
  const q = useQuery({ queryKey: ['admin-mentors'], queryFn: async () => (await api.get<{ mentors: Mentor[]; requests: Request[] }>('/admin/mentors')).data });
  const done = () => {
    setTarget(null);
    setReason('');
    void qc.invalidateQueries({ queryKey: ['admin-mentors'] });
  };
  const off = useMutation({
    mutationFn: async () => api.post(`/admin/mentors/${target!.id}/deactivate`, { reason }),
    onSuccess: done,
    onError: () => toast.error(t('adminMentors.failed')),
  });
  const on = useMutation({
    mutationFn: async (id: string) => api.post(`/admin/mentors/${id}/reactivate`),
    onSuccess: done,
    onError: () => toast.error(t('adminMentors.failed')),
  });
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
  const mentors = q.data?.mentors ?? [];
  const requests = q.data?.requests ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('adminMentors.title')} subtitle={t('adminMentors.intro')} />
      <Card title={t('adminMentors.mentors')} padding="none">
        {mentors.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">{t('adminMentors.none')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  {(['name', 'city', 'profession', 'helped', 'requestsCount', 'status'] as const).map((k) => (
                    <th key={k} className="px-4 py-2 font-semibold">
                      {t(`adminMentors.${k}`)}
                    </th>
                  ))}
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {mentors.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2 font-medium text-ink">{m.name}</td>
                    <td className="px-4 py-2">{m.city}</td>
                    <td className="px-4 py-2">{m.profession}</td>
                    <td className="px-4 py-2">{m.helped}</td>
                    <td className="px-4 py-2">{m.requests}</td>
                    <td className="px-4 py-2">
                      <Badge tone={m.active ? 'success' : 'danger'} title={m.deactivatedReason ?? undefined}>
                        {m.active ? t('adminMentors.active') : t('adminMentors.off')}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {m.active ? (
                        <Button size="sm" variant="secondary" onClick={() => setTarget(m)}>
                          {t('adminMentors.deactivate')}
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" loading={on.isPending} onClick={() => on.mutate(m.id)}>
                          {t('adminMentors.reactivate')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {target && (
        <Card title={`${t('adminMentors.deactivate')}: ${target.name}`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              off.mutate();
            }}
            className="space-y-3"
          >
            <Field label={t('adminMentors.reason')}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder={t('adminMentors.reasonPh')} />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" loading={off.isPending} disabled={reason.trim().length < 5}>
                {t('adminMentors.confirm')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setTarget(null)}>
                {t('adminMentors.cancel')}
              </Button>
            </div>
          </form>
        </Card>
      )}
      <Card title={t('adminMentors.requests')} padding="none">
        {requests.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">{t('adminMentors.noRequests')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  {(['date', 'mentee', 'mentor', 'message', 'status'] as const).map((k) => (
                    <th key={k} className="px-4 py-2 font-semibold">
                      {t(`adminMentors.${k}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap px-4 py-2">{day(r.createdAt)}</td>
                    <td className="px-4 py-2">{r.mentee}</td>
                    <td className="px-4 py-2">{r.mentor}</td>
                    <td className="max-w-xs truncate px-4 py-2" title={r.message}>
                      {r.message}
                    </td>
                    <td className="px-4 py-2">
                      <Badge tone={TONE[r.status]}>{t(`mentors.status.${r.status}`)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default AdminMentors;
