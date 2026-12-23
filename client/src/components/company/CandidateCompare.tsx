import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { registerCopy } from '@/i18n';
import { pagesEmployerCompare } from '@/i18n/pagesEmployerCompare';
import { useL10n } from '@/lib/l10n';
import type { L10n } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { useJobLabels } from '@/components/jobs/labels';
import { EmployerSkillVideos } from '@/components/skillVideos/EmployerSkillVideos';
import type { SkillVideoBase } from '@/components/skillVideos/api';
import type { ApplicationStatus } from '@/components/jobs/types';

registerCopy(pagesEmployerCompare);

/** One compared candidate (server: lib/employerCompare.ts — only list data + certificate / document readiness / stage). */
export interface CompareItem {
  applicationId: string;
  name: string;
  vacancy: L10n;
  profession: string | null;
  experienceYears: number | null;
  germanLevel: string | null;
  germanCertificate: boolean;
  drivingLicence: string | null;
  documentReadiness: number | null;
  stage: string | null;
  applicationStatus: ApplicationStatus;
  introVideo: { id: string; durationSec: number | null; hasPoster: boolean } | null;
}

export const MAX_COMPARE = 3;

/** Side-by-side view of 2–3 presented candidates (GET /company/candidates/compare). */
export const CandidateCompare = ({ ids, videos, onClose }: { ids: string[]; videos: Map<string, SkillVideoBase[]> | undefined; onClose: () => void }) => {
  const { t } = useTranslation();
  const { tr } = useL10n();
  const L = useJobLabels();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['company-candidates', 'compare', ids.join(',')],
    queryFn: async () => (await api.get<{ items: CompareItem[] }>('/company/candidates/compare', { params: { ids: ids.join(',') } })).data.items,
  });
  const dash = '—';
  const rows: { key: string; cell: (c: CompareItem) => React.ReactNode }[] = [
    { key: 'vacancy', cell: (c) => tr(c.vacancy) },
    { key: 'profession', cell: (c) => c.profession ?? dash },
    { key: 'experience', cell: (c) => (c.experienceYears != null ? L.years(c.experienceYears) : dash) },
    { key: 'german', cell: (c) => L.german(c.germanLevel) },
    { key: 'certificate', cell: (c) => (c.germanCertificate ? t('employerCompare.yes') : t('employerCompare.no')) },
    { key: 'licence', cell: (c) => c.drivingLicence || dash },
    {
      key: 'documents',
      cell: (c) =>
        c.documentReadiness == null ? (
          dash
        ) : (
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <span className="block h-full rounded-full bg-primary" style={{ width: `${c.documentReadiness}%` }} />
            </span>
            {c.documentReadiness} %
          </span>
        ),
    },
    { key: 'stage', cell: (c) => (c.stage ? t(`placement.public.visa.steps.${c.stage}`) : dash) },
    { key: 'status', cell: (c) => L.appStatus(c.applicationStatus) },
  ];
  return (
    <Modal open onClose={onClose} title={t('employerCompare.title')} size="2xl" closeLabel={t('employerCompare.close')}>
      {isLoading ? (
        <p className="flex items-center gap-2 text-muted" role="status">
          <Spinner className="size-4" /> {t('employerCompare.loading')}
        </p>
      ) : isError || !data ? (
        <p className="text-danger-fg" role="alert">
          {t('employerCompare.error')}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
              <thead>
                <tr>
                  <td />
                  {data.map((c) => (
                    <th key={c.applicationId} scope="col" className="px-3 pb-3 align-bottom text-base font-semibold text-ink">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-line">
                    <th scope="row" className="w-40 px-3 py-2.5 align-top font-medium text-muted">
                      {t(`employerCompare.rows.${r.key}`)}
                    </th>
                    {data.map((c) => (
                      <td key={c.applicationId} className="px-3 py-2.5 align-top text-ink">
                        {r.cell(c)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-line">
                  <th scope="row" className="px-3 py-2.5 align-top font-medium text-muted">
                    {t('employerCompare.rows.video')}
                  </th>
                  {data.map((c) => (
                    <td key={c.applicationId} className="min-w-48 px-3 py-2.5 align-top">
                      {c.introVideo ? (
                        <EmployerSkillVideos
                          applicationId={c.applicationId}
                          videos={(videos?.get(c.applicationId) ?? []).filter((v) => v.id === c.introVideo!.id)}
                          className="rounded-xl border border-line bg-surface p-2"
                        />
                      ) : (
                        <span className="text-muted">{t('employerCompare.noVideo')}</span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-muted">{t('employerCompare.privacy')}</p>
        </>
      )}
    </Modal>
  );
};
