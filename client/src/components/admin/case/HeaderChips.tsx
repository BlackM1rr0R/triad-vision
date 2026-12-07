import { ForecastChip } from '@/components/journey/ForecastStrip';
import DuplicateBadge from '@/components/duplicates/DuplicateBadge';
import { useRelationLabel } from '@/components/journey/Family';
import { Badge } from '@/components/ui/Badge';

/**
 * Status chips of the sticky case header (own chunk): family relation, decision forecast and the "possible duplicate" badge.
 * (The client-data confirmation chip "Məlumat təsdiqlənməyib" was removed: the feature is not used — owner QA 2026-12.)
 */
export default function HeaderChips({ caseId, clientId, relation }: { caseId: string; clientId: string; relation: string | null; onOpenData?: () => void }) {
  const relationLabel = useRelationLabel()(relation);
  return (
    <>
      {relationLabel && <Badge tone="accent">{relationLabel}</Badge>}
      <ForecastChip caseId={caseId} className="min-h-6 py-0.5 text-[11px]" />
      <DuplicateBadge userId={clientId} />
    </>
  );
}
