import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import clsx from 'clsx';
import { Download, ExternalLink, Stamp } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesAdminVisas } from '@/i18n/pagesAdminVisas';
import { useL10n } from '@/lib/l10n';
import { usePageTitle } from '@/lib/usePageTitle';
import { EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/admin/ui';
import { Spinner } from '@/components/ui/Spinner';
import { usePartnerOptions } from '@/components/partners/api';
import { downloadBlob } from '@/components/cv/types';

registerCopy(pagesAdminVisas);

type Validity = 'expired' | 'soon' | 'valid' | 'unknown';

/** GET /api/admin/visas (server routes/admin/visas.ts). */
interface Row {
  caseId: string;
  number: string;
  clientName: string;
  visaType: string;
  visaLabel: string | null;
  validFrom: string | null;
  validTo: string | null;
  partnerId: string | null;
  partnerName: string | null;
  referrerId: string | null;
  referrerName: string | null;
  files: { id: string; name: string }[];
  validity: Validity;
}

const TONE: Record<Validity, string> = {
  expired: 'bg-danger-bg text-danger-fg',
  soon: 'bg-warning-bg text-warning-fg',
  valid: 'bg-success-bg text-success-fg',
  unknown: 'bg-neutral-bg text-neutral-fg',
};

const FILTER_KEYS = ['search', 'expiry', 'validFrom', 'validTo', 'partnerId', 'hasFile'] as const;

/** /admin/visas — "Vizalar": issued visas (approved cases) with validity, visa file and partner; CSV / Excel export. */
const Visas = () => {
  const { t } = useTranslation();
  const { date } = useL10n();
  usePageTitle(t('adminVisas.page.title'));
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState<'csv' | 'xlsx' | null>(null);
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ''])) as Record<(typeof FILTER_KEYS)[number], string>;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<string, string>;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  const { data: partners } = usePartnerOptions();
  const list = useQuery({
    queryKey: ['admin-visas', query, page],
    queryFn: async () => (await api.get<{ items: Row[]; total: number; pageSize: number; expiringSoon: number }>('/admin/visas', { params: { ...query, page } })).data,
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.items ?? [];
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  const download = async (format: 'csv' | 'xlsx') => {
    setBusy(format);
    try {
      const res = await api.get<Blob>('/admin/visas/export', { params: { ...query, format }, responseType: 'blob' });
      downloadBlob(res.data, `vizalar-${new Date().toISOString().slice(0, 10)}.${format}`);
    } catch {
      toast.error(t('adminVisas.page.exportFailed'));
    } finally {
      setBusy(null);
    }
  };

  const select = (key: (typeof FILTER_KEYS)[number], label: string, options: [string, string][]) => (
    <label className="block min-w-[10rem]">
      <span className="label mb-1.5 block">{label}</span>
      <select className="input" value={filters[key]} onChange={(e) => setParam(key, e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div>
      <PageHead
        title={t('adminVisas.page.title')}
        subtitle={t('adminVisas.page.subtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            {(['csv', 'xlsx'] as const).map((f) => (
              <button key={f} type="button" className="btn-secondary btn-sm" disabled={!!busy} onClick={() => void download(f)}>
                {busy === f ? <Spinner className="size-3.5" /> : <Download className="size-3.5" aria-hidden />} {t(f === 'csv' ? 'adminVisas.page.exportCsv' : 'adminVisas.page.exportXlsx')}
              </button>
            ))}
          </div>
        }
      />

      <div className="card mb-4 flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <label className="block min-w-[14rem] flex-1">
          <span className="label mb-1.5 block">{t('adminVisas.page.search')}</span>
          <input
            type="search"
            className="input"
            defaultValue={filters.search}
            placeholder={t('adminVisas.page.searchPh')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setParam('search', e.currentTarget.value.trim());
            }}
            onBlur={(e) => setParam('search', e.currentTarget.value.trim())}
          />
        </label>
        {select('expiry', t('adminVisas.page.expiry'), [
          ['', t('adminVisas.page.expiryAll')],
          ['soon', t('adminVisas.page.expirySoon')],
          ['expired', t('adminVisas.page.expiryExpired')],
          ['valid', t('adminVisas.page.expiryValid')],
        ])}
        <label className="block">
          <span className="label mb-1.5 block">{t('adminVisas.page.validToFrom')}</span>
          <input type="date" className="input" value={filters.validFrom} onChange={(e) => setParam('validFrom', e.target.value)} />
        </label>
        <label className="block">
          <span className="label mb-1.5 block">{t('adminVisas.page.validToTo')}</span>
          <input type="date" className="input" value={filters.validTo} onChange={(e) => setParam('validTo', e.target.value)} />
        </label>
        {select('partnerId', t('adminVisas.page.partner'), [
          ['', t('adminVisas.page.partnerAll')],
          ['none', t('adminVisas.page.partnerNone')],
          ...(partners ?? []).map((p): [string, string] => [p.id, p.name]),
        ])}
        {select('hasFile', t('adminVisas.page.hasFile'), [
          ['', t('adminVisas.page.hasFileAll')],
          ['yes', t('adminVisas.page.hasFileYes')],
          ['no', t('adminVisas.page.hasFileNo')],
        ])}
        {list.data && (
          <p className="ml-auto flex flex-wrap gap-2 text-xs font-semibold">
            <span className="badge bg-sunken text-ink">{t('adminVisas.page.count', { count: list.data.total })}</span>
            {list.data.expiringSoon > 0 && (
              <button type="button" className={clsx('badge', TONE.soon)} onClick={() => setParam('expiry', 'soon')}>
                {t('adminVisas.page.soonCount', { count: list.data.expiringSoon })}
              </button>
            )}
          </p>
        )}
      </div>

      {list.isLoading ? (
        <LoadingBlock />
      ) : list.error ? (
        <ErrorBlock error={list.error} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState icon={Stamp} title={t('adminVisas.page.empty')}>
            {t('adminVisas.page.emptyHint')}
          </EmptyState>
        </div>
      ) : (
        <div className={clsx('card overflow-x-auto', list.isFetching && 'opacity-70')}>
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b border-line bg-surface/60 text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('adminVisas.page.client')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('adminVisas.page.case')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('adminVisas.page.visaType')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('adminVisas.page.valid')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('adminVisas.page.file')}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t('adminVisas.page.partnerCol')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.caseId} className="hover:bg-surface/40">
                  <td className="px-4 py-2.5 font-medium text-ink">{r.clientName}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <Link to={`/admin/cases/${r.caseId}`} className="code-id text-xs text-link hover:underline">
                      {r.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    {t(`adminVisas.visaTypes.${r.visaType}`, { defaultValue: r.visaType })}
                    {r.visaLabel && <span className="block text-[11px] text-muted">{r.visaLabel}</span>}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="block">
                      {r.validFrom ? date(r.validFrom) : '—'} – {r.validTo ? date(r.validTo) : '—'}
                    </span>
                    <span className={clsx('badge mt-0.5 text-[10px]', TONE[r.validity])}>{t(`adminVisas.validity.${r.validity}`)}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    {r.files.length ? (
                      r.files.map((f) => (
                        <a key={f.id} href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-link hover:underline" title={f.name}>
                          <ExternalLink className="size-3.5 shrink-0" aria-hidden /> {t('adminVisas.page.openFile')}
                        </a>
                      ))
                    ) : (
                      <span className="text-xs text-muted">{t('adminVisas.page.noFile')}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {r.partnerId && (
                      <Link to={`/admin/partners/${r.partnerId}`} className="block text-link hover:underline">
                        {r.partnerName}
                      </Link>
                    )}
                    {r.referrerId && (
                      <Link to={`/admin/partners/${r.referrerId}`} className="block text-muted hover:text-link hover:underline">
                        {r.referrerName}
                      </Link>
                    )}
                    {!r.partnerId && !r.referrerId && <span className="text-muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-2 text-xs">
              <button type="button" className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>
                {t('adminVisas.page.prev')}
              </button>
              <span className="text-muted">{t('adminVisas.page.pageOf', { page, pages })}</span>
              <button type="button" className="btn-secondary btn-sm" disabled={page >= pages} onClick={() => setParam('page', String(page + 1))}>
                {t('adminVisas.page.next')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Visas;
