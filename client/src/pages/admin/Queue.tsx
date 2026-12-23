import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Megaphone, Printer } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { registerCopy } from '@/i18n';
import { pagesQueueFamily } from '@/i18n/pagesQueueFamily';
import { usePageTitle } from '@/lib/usePageTitle';

registerCopy(pagesQueueFamily);

/** Admin → Növbə (/admin/queue): today's walk-in queue (call next / done / no-show) and the printable QR to /visit. */
interface Item {
  id: string;
  number: number;
  firstName: string;
  phone: string;
  isClient: boolean;
  status: 'WAITING' | 'CALLED' | 'DONE' | 'NO_SHOW' | 'EXPIRED' | 'LEFT';
  createdAt: string;
}
interface Data {
  dayKey: string;
  minutesEach: number;
  visitUrl: string;
  items: Item[];
}
const TONE = { WAITING: 'warning', CALLED: 'brand', DONE: 'success', NO_SHOW: 'danger', EXPIRED: 'neutral', LEFT: 'neutral' } as const;

const AdminQueue = () => {
  const { t } = useTranslation();
  usePageTitle(t('queueAdmin.title'));
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-queue'], refetchInterval: 10_000, queryFn: async () => (await api.get<Data>('/admin/queue')).data });
  const act = useMutation({
    mutationFn: async (a: { path: string }) => (await api.post(`/admin/queue/${a.path}`)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-queue'] }),
    onError: (e: unknown) => toast.error((e as { response?: { data?: { error?: string } } })?.response?.data?.error === 'QUEUE_EMPTY' ? t('queueAdmin.queueEmpty') : t('queueAdmin.failed')),
  });
  const items = q.data?.items ?? [];
  const waiting = items.filter((i) => i.status === 'WAITING').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('queueAdmin.title')}
        subtitle={t('queueAdmin.intro')}
        actions={
          <Button icon={Megaphone} onClick={() => act.mutate({ path: 'next' })} loading={act.isPending} disabled={!waiting}>
            {t('queueAdmin.callNext')} {waiting ? `(${waiting})` : ''}
          </Button>
        }
      />
      <Card>
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{t('queueAdmin.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  <th className="py-2 pr-4">{t('queueAdmin.number')}</th>
                  <th className="py-2 pr-4">{t('queueAdmin.name')}</th>
                  <th className="py-2 pr-4">{t('queueAdmin.phone')}</th>
                  <th className="py-2 pr-4">{t('queueAdmin.time')}</th>
                  <th className="py-2 pr-4">{t('queueAdmin.status')}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-t border-line">
                    <td className="py-2 pr-4 font-semibold tabular-nums">{i.number}</td>
                    <td className="py-2 pr-4">
                      {i.firstName} {i.isClient && <Badge tone="brand">{t('queueAdmin.client')}</Badge>}
                    </td>
                    <td className="py-2 pr-4 tabular-nums">{i.phone}</td>
                    <td className="py-2 pr-4 tabular-nums">{new Date(i.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Baku' })}</td>
                    <td className="py-2 pr-4">
                      <Badge tone={TONE[i.status]}>{t(`queueAdmin.statuses.${i.status}`)}</Badge>
                    </td>
                    <td className="py-2">
                      <div className="flex justify-end gap-2">
                        {i.status === 'WAITING' && (
                          <Button size="sm" onClick={() => act.mutate({ path: `${i.id}/call` })}>
                            {t('queueAdmin.call')}
                          </Button>
                        )}
                        {(i.status === 'WAITING' || i.status === 'CALLED') && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => act.mutate({ path: `${i.id}/done` })}>
                              {t('queueAdmin.done')}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `${i.id}/no-show` })}>
                              {t('queueAdmin.noShow')}
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {q.data && <p className="mt-3 text-xs text-muted">{t('queueAdmin.minutesEach', { count: q.data.minutesEach })}</p>}
      </Card>
      <Card title={t('queueAdmin.qrTitle')} subtitle={t('queueAdmin.qrText')}>
        <div className="flex flex-wrap items-center gap-6">
          <img src="/api/admin/queue/qr.svg" alt="QR" className="size-56 rounded-xl border border-line bg-white p-2 print:size-96" />
          <div className="space-y-2">
            {q.data && <p className="break-all text-sm text-muted">{q.data.visitUrl}</p>}
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
              {t('queueAdmin.print')}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default AdminQueue;
