import { prisma } from '../../db.js';
import { normaliseAgentCode } from '../agents/referral.js';
import { conflict, badRequest } from '../http.js';
import { codeInUse } from '../partners/owned.js';

/**
 * Referral number / code of a referrer (ReferralPartner.code — the same code behind the sign-up links /p/CODE and
 * /register?ref=CODE, so existing links keep working). New referrers get the next free "REF-0001" style number, or a
 * custom code staff type in (unique across partners, agents and client codes: 409 PARTNER_CODE_TAKEN).
 */
export const REF_PREFIX = 'REF-';
const REF_RE = /^REF-(\d{1,8})$/;

/** Pure: the number after the highest "REF-NNNN" (4 digits at least). */
export const nextRefNumber = (codes: (string | null)[]) => {
  let max = 0;
  for (const c of codes) {
    const m = c ? REF_RE.exec(c) : null;
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${REF_PREFIX}${String(max + 1).padStart(4, '0')}`;
};

/** The next free REF-NNNN code. */
export const nextReferrerCode = async () => {
  const rows = await prisma.referralPartner.findMany({ where: { code: { startsWith: REF_PREFIX } }, select: { code: true } });
  let code = nextRefNumber(rows.map((r) => r.code));
  for (let i = 0; i < 50 && (await codeInUse(code)); i++) code = nextRefNumber([...rows.map((r) => r.code), code]);
  return code;
};

/** A custom code typed by staff: normalised, 3–32 chars, unique (except the referrer itself). */
export const customReferrerCode = async (raw: string, exceptPartnerId?: string) => {
  const code = normaliseAgentCode(raw);
  if (code.length < 3) throw badRequest('INVALID_CODE');
  if (await codeInUse(code, exceptPartnerId)) throw conflict('PARTNER_CODE_TAKEN');
  return code;
};

/** Custom when given, else the next REF number. */
export const referrerCodeFor = async (raw: string | null | undefined, exceptPartnerId?: string) => (raw?.trim() ? customReferrerCode(raw, exceptPartnerId) : nextReferrerCode());
