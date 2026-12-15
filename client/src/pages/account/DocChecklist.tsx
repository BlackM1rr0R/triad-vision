import { Navigate, useSearchParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/Skeleton';
import { useNextStep } from '@/components/portal/usePortalNav';

/**
 * Old route /account/checklist ("Sənəd siyahısı"): the cabinet has ONE "Sənədlər" area (case page, tab "docs":
 * received documents + the checklist with uploads + my uploads), so the old page only redirects there
 * (`?case=<id>` = a family member's case; without a case → the case list).
 */
export default function AccountDocChecklist() {
  const [params] = useSearchParams();
  const asked = params.get('case');
  const next = useNextStep(!asked);
  const caseId = asked ?? next.data?.case?.id ?? null;
  if (!asked && next.isLoading) return <Skeleton className="h-40 w-full" />;
  return <Navigate to={caseId ? `/account/cases/${caseId}?tab=docs#mine` : '/account/cases'} replace />;
}
