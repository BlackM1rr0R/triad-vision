/** Where a public lead (Inquiry) came from; the "My work" card shows it under the title. Pure. */
export type InquiryOrigin = 'site' | 'event' | 'externalJob' | 'agent' | 'partner' | 'landing';

export const inquiryOrigin = (q: { source?: string | null; agentId?: string | null; partnerId?: string | null; landingPageId?: string | null }): InquiryOrigin => {
  const src = q.source ?? '';
  if (src.startsWith('event:')) return 'event';
  if (src.startsWith('external-job:')) return 'externalJob';
  if (q.agentId) return 'agent';
  if (q.partnerId) return 'partner';
  if (q.landingPageId) return 'landing';
  return 'site';
};
