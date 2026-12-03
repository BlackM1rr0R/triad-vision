import type { Prisma } from '@prisma/client';

/**
 * Two separate links between a case and a ReferralPartner (migration 20261216100000_case_referrer):
 *   - `Case.referrerId` — the referrer (ReferralPartner.isReferrer, Baku people who bring clients). The client
 *     belongs to them (User.ownerPartnerId); the referrer portal, the referrer tree, the Drive " · Ref <name>" suffix.
 *   - `Case.partnerId`  — the German partner firm (Drive "Partnyor", folders under Partner/<name>, document workflow).
 * Assigning / removing a firm never touches the referrer link and vice versa.
 *
 * A ReferralPartner is either a referrer or a firm, so "cases of partner X" is either column — matched on both, so
 * a partner whose isReferrer flag was switched later still sees all of their cases.
 */

/** Which Case column links cases to this partner. */
export const caseLinkField = (partner: { isReferrer?: boolean | null }): 'referrerId' | 'partnerId' => (partner.isReferrer ? 'referrerId' : 'partnerId');

/** `where` for the cases of one partner (referrer or firm). */
export const casesOfPartner = (partnerId: string): Prisma.CaseWhereInput => ({ OR: [{ partnerId }, { referrerId: partnerId }] });

/** `where` for the cases of several partners. */
export const casesOfPartners = (ids: string[]): Prisma.CaseWhereInput => ({ OR: [{ partnerId: { in: ids } }, { referrerId: { in: ids } }] });

/** Every partner id a case is linked to (firm and / or referrer), for grouping per partner. */
export const linkedPartnerIds = (c: { partnerId?: string | null; referrerId?: string | null }) =>
  [...new Set([c.partnerId, c.referrerId].filter((x): x is string => !!x))];

/**
 * Pure mirror of the migration backfill: a case whose partnerId points at a referrer moves it to referrerId;
 * a case without a referrer gets the client's referrer owner. Returns only the rows that change.
 */
export const backfillLinks = (
  cases: { id: string; partnerId: string | null; referrerId: string | null; ownerPartnerId: string | null }[],
  referrerIds: ReadonlySet<string>,
) => {
  const out: { id: string; partnerId: string | null; referrerId: string | null }[] = [];
  for (const c of cases) {
    let partnerId = c.partnerId;
    let referrerId = c.referrerId;
    if (partnerId && referrerIds.has(partnerId)) {
      referrerId = referrerId ?? partnerId;
      partnerId = null;
    }
    if (!referrerId && c.ownerPartnerId && referrerIds.has(c.ownerPartnerId)) referrerId = c.ownerPartnerId;
    if (partnerId !== c.partnerId || referrerId !== c.referrerId) out.push({ id: c.id, partnerId, referrerId });
  }
  return out;
};
