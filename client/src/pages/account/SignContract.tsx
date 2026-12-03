import { Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { PageLoader } from '@/components/ui/Spinner';
import { clientKey, nextSignerOf, type ClientStep } from '@/components/caseContracts/api';

/**
 * /account/cases/:id/sign — "Müqaviləni imzalayın" (status line, next-step card, dashboard) opens the signing page
 * straight away: the client's open signer row of the case contract (/account/signatures/:signerId). Nothing to sign
 * (signed meanwhile, withdrawn …): the case's contract card.
 */
export default function SignContractPage() {
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: clientKey(id),
    queryFn: async () => (await api.get<{ steps: ClientStep[] }>(`/account/case-contracts/cases/${id}`)).data.steps,
    enabled: !!id,
  });
  if (q.isLoading) return <PageLoader />;
  const signerId = q.data ? nextSignerOf(q.data) : null;
  return <Navigate replace to={signerId ? `/account/signatures/${signerId}` : `/account/cases/${id}?tab=docs#contract`} />;
}
