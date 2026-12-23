import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Printer } from 'lucide-react';
import { api } from '@/lib/api';
import { useL10n } from '@/lib/l10n';
import { useBrand } from '@/lib/brand';
import { usePageTitle } from '@/lib/usePageTitle';
import { registerCopy } from '@/i18n';
import { pagesPrintFolder } from '@/i18n/pagesPrintFolder';
import type { CaseDetail } from '@/lib/types';
import { folderItems } from '@/lib/printFolder/order';
import { buttonClass } from '@/components/ui/Button';

registerCopy(pagesPrintFolder);

/** Print rules: A4, one sheet per page, everything else on the page (site chrome, dialogs, toasts) hidden. */
const PRINT_CSS = `
@page { size: A4; margin: 15mm; }
@media print {
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body *:not(.pf-root):not(.pf-root *):not(:has(.pf-root)) { display: none !important; }
  *:has(> .pf-root), *:has(.pf-root) { position: static !important; padding: 0 !important; margin: 0 !important; overflow: visible !important; height: auto !important; min-height: 0 !important; width: auto !important; max-width: none !important; transform: none !important; border: 0 !important; box-shadow: none !important; background: transparent !important; }
  .pf-root { padding: 0 !important; margin: 0 !important; color: #000; }
  .pf-noprint { display: none !important; }
  .pf-sheet { break-after: page; page-break-after: always; min-height: 260mm; box-shadow: none !important; border: 0 !important; border-radius: 0 !important; margin: 0 !important; }
  .pf-sheet:last-of-type { break-after: auto; page-break-after: auto; }
}
`;

/**
 * /account/cases/:id/print-folder: cover sheet, checklist and one separator sheet per document. Read-only: it uses the
 * case the case view already loads (same query key), so "view as client" works and nothing is written.
 */
export default function PrintFolder() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { tr, dateTime } = useL10n();
  const brand = useBrand();
  usePageTitle(t('printFolder.title'));
  const { data, isLoading, error } = useQuery({
    queryKey: ['case', id],
    queryFn: async () => (await api.get<{ case: CaseDetail }>(`/cases/${id}`)).data.case,
    enabled: !!id,
  });

  if (isLoading) return <p className="p-6 text-muted">{t('printFolder.loading')}</p>;
  if (error || !data) return <p className="p-6 text-danger-fg">{t('printFolder.error')}</p>;

  const items = folderItems(data.requirements, data.status);
  const done = items.filter((i) => i.accepted).length;
  const clientName = `${data.client.firstName} ${data.client.lastName}`.trim();

  return (
    <div className="pf-root mx-auto max-w-3xl space-y-6 px-4 py-6">
      <style>{PRINT_CSS}</style>
      <div className="pf-noprint flex flex-wrap items-center justify-between gap-3">
        <Link to={`/account/cases/${data.id}?tab=docs`} className={buttonClass({ variant: 'ghost' })}>
          <ArrowLeft className="size-4" aria-hidden /> {t('printFolder.back')}
        </Link>
        <button type="button" className={buttonClass({ size: 'lg' })} onClick={() => window.print()} disabled={!items.length}>
          <Printer className="size-4" aria-hidden /> {t('printFolder.print')}
        </button>
      </div>
      <p className="pf-noprint text-sm text-muted">{t('printFolder.intro')}</p>
      {!items.length && <p className="pf-noprint rounded-2xl bg-sunken p-5 text-ink">{t('printFolder.empty')}</p>}

      {/* Sheet 1: cover */}
      <section className="pf-sheet card flex min-h-[70vh] flex-col items-center justify-center rounded-2xl p-10 text-center" aria-labelledby="pf-cover">
        <p className="font-display text-3xl font-semibold tracking-wide">{brand.name}</p>
        {brand.tagline && <p className="mt-1 text-sm text-muted">{brand.tagline}</p>}
        <h1 id="pf-cover" className="mt-12 font-display text-4xl font-semibold">
          {t('printFolder.coverTitle')}
        </h1>
        <dl className="mt-10 grid gap-4 text-left text-lg">
          <div>
            <dt className="text-sm text-muted">{t('printFolder.client')}</dt>
            <dd className="font-semibold">{clientName}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">{t('printFolder.caseNo')}</dt>
            <dd className="font-semibold">{data.number}</dd>
          </div>
          {data.visaCategory && (
            <div>
              <dt className="sr-only">{data.visaCategory.visaLabel}</dt>
              <dd className="text-muted">{tr(data.visaCategory.title)}</dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-muted">{t('printFolder.phone')}</dt>
            <dd className="font-semibold">{brand.phone}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">{t('printFolder.printedOn')}</dt>
            <dd>{dateTime(new Date())}</dd>
          </div>
        </dl>
      </section>

      {/* Sheet 2: checklist */}
      {items.length > 0 && (
        <section className="pf-sheet card rounded-2xl p-8" aria-labelledby="pf-list">
          <h2 id="pf-list" className="font-display text-2xl font-semibold">
            {t('printFolder.checklistTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('printFolder.progress', { done, total: items.length })}</p>
          <ol className="mt-6 divide-y divide-line">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-4 py-3">
                <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded border-2 border-ink text-base leading-none">
                  {i.accepted ? '✓' : ''}
                </span>
                <span className="w-7 shrink-0 text-right font-semibold tabular-nums">{i.n}.</span>
                <span className="min-w-0 flex-1 font-medium">
                  {tr(i.title)}
                  <span className="ml-2 text-xs font-normal text-muted">{i.required ? t('printFolder.required') : t('printFolder.optional')}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold">{i.accepted ? t('printFolder.accepted') : t('printFolder.pending')}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* One separator sheet per document */}
      {items.map((i) => {
        const note = tr(i.description);
        return (
          <section key={i.id} className="pf-sheet card flex min-h-[70vh] flex-col items-center justify-center rounded-2xl p-10 text-center" aria-labelledby={`pf-doc-${i.n}`}>
            <p aria-hidden className="font-display text-[10rem] font-semibold leading-none">
              {i.n}
            </p>
            <h2 id={`pf-doc-${i.n}`} className="mt-6 font-display text-3xl font-semibold">
              {tr(i.title)}
            </h2>
            <p className="mt-2 text-sm text-muted">{t('printFolder.sheetOf', { n: i.n, total: items.length })}</p>
            {note && (
              <div className="mt-10 max-w-md text-left">
                <p className="text-sm font-semibold uppercase tracking-wide text-muted">{t('printFolder.whatToPut')}</p>
                <p className="mt-1 text-lg">{note}</p>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
