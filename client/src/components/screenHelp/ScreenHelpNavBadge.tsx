import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesScreenHelp } from '@/i18n/pagesScreenHelp';

registerCopy(pagesScreenHelp);

/** Number of clients waiting for screen help ("Ekranımı göstər") on the "Ekran yardımı" nav item; same query as the page. */
export const ScreenHelpNavBadge = ({ collapsed }: { collapsed: boolean }) => {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ['admin-screen-help'],
    queryFn: async () => (await api.get<{ waiting: unknown[] }>('/admin/screen-help')).data,
    select: (d) => d.waiting.length,
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });
  if (!data) return null;
  const label = t('adminScreenHelp.navBadge', { count: data });
  return (
    <span
      title={label}
      aria-label={label}
      className={clsx(
        'grid min-w-5 place-items-center rounded-full bg-danger px-1.5 code-id text-[11px] leading-[18px] font-medium text-white tabular-nums',
        collapsed ? 'absolute top-0.5 right-0.5 min-w-4 text-[10px] leading-4' : 'ml-auto',
      )}
    >
      {data > 99 ? '99+' : data}
    </span>
  );
};
