import { prisma } from '../../db.js';

export interface PartnerUploader {
  partnerId: string;
  name: string;
  referrer: boolean;
}

/**
 * Which of these logins work in a partner's portal (the partner's own login or a team member), for the staff
 * label "Referal yüklədi: İlqar Abbasov" / "Partnyor yüklədi: …" on documents uploaded on a client's behalf.
 */
export const partnerUploadersOf = async (userIds: (string | null | undefined)[]): Promise<Map<string, PartnerUploader>> => {
  const ids = [...new Set(userIds.filter((v): v is string => !!v))];
  const out = new Map<string, PartnerUploader>();
  if (!ids.length) return out;
  const members = await prisma.partnerMember.findMany({ where: { userId: { in: ids } }, select: { userId: true, partnerId: true } });
  const partners = await prisma.referralPartner.findMany({
    where: { OR: [{ userId: { in: ids } }, { id: { in: members.map((m) => m.partnerId) } }] },
    select: { id: true, name: true, isReferrer: true, userId: true },
  });
  const byId = new Map(partners.map((p) => [p.id, p]));
  for (const m of members) {
    const p = byId.get(m.partnerId);
    if (p) out.set(m.userId, { partnerId: p.id, name: p.name, referrer: p.isReferrer });
  }
  for (const p of partners) if (p.userId && ids.includes(p.userId)) out.set(p.userId, { partnerId: p.id, name: p.name, referrer: p.isReferrer });
  return out;
};
