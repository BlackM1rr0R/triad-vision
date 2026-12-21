import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { getImpersonation } from '@/lib/api';
import { celebrateOnce } from '@/components/motion/celebrate';
import { stepLabel } from '@/components/portal/stepLabel';
import type { DocProgressOverview } from '@/components/docProgress/model';
import { newlyCompletedStages } from './celebration';

const storeKey = (caseId: string) => `tv_stages_done:${caseId}`;

/**
 * A stage was completed since the last visit: a short confetti burst and one line of congratulations — once per stage,
 * case and device (localStorage). The first visit only remembers the stages that are already done. The burst does
 * nothing with reduced motion (components/motion/celebrate); the line still shows. Staff looking at the cabinet as the
 * client neither see nor use it up; without storage it never runs.
 */
export const useStageCelebration = (o: DocProgressOverview | undefined) => {
  const { t } = useTranslation();
  useEffect(() => {
    if (!o || getImpersonation() !== null) return;
    let seen: string[] | null;
    try {
      const raw = localStorage.getItem(storeKey(o.caseId));
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      seen = Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : null;
      const done = o.steps.filter((s) => s.state === 'done').map((s) => s.key);
      localStorage.setItem(storeKey(o.caseId), JSON.stringify([...new Set([...(seen ?? []), ...done])]));
    } catch {
      return;
    }
    const stage = newlyCompletedStages(seen, o).at(-1);
    if (!stage) return;
    celebrateOnce(`stage:${o.caseId}:${stage}`, { count: 60 });
    toast.success(t('cabUi.stage.completed', { stage: stepLabel(t, stage, o.visaType) }), { id: `stage-${o.caseId}-${stage}` });
  }, [o, t]);
};
