import type { ApplicationStatus } from '@prisma/client';
import { prisma } from '../db.js';
import { badRequest } from './http.js';
import { anonymisedName, employerVisibleWhere } from './vacancies.js';
import { itemState } from './account/docChecklist.js';
import { caseForEmployer, visaProgressForCase } from './placement/visaProgress.js';
import { employerVideoWhere } from './skillVideos/core.js';

/**
 * Side-by-side comparison of 2–3 presented candidates for an employer (GET /api/company/candidates/compare?ids=…).
 *
 * Only data the employer already sees in its candidate list (lib/vacancies.ts anonymisedProfile: first name +
 * initial, profession, experience, German level, driving licence) plus two derived values: whether the candidate
 * has a passed German exam, and the share of required documents accepted. Never contact data, passport data,
 * birth date, address, notes or ids of the person. Every candidate must have an application to one of THIS company's
 * vacancies in an employer-visible status — the same rule as the candidate list and the skill-video route.
 */
export const COMPARE_MIN = 2;
export const COMPARE_MAX = 3;

/** The only keys a compared candidate may carry (the unit test pins this list). */
export const COMPARE_KEYS = [
  'applicationId',
  'name',
  'vacancy',
  'profession',
  'experienceYears',
  'germanLevel',
  'germanCertificate',
  'drivingLicence',
  'documentReadiness',
  'stage',
  'applicationStatus',
  'introVideo',
] as const;

export interface CompareFacts {
  applicationId: string;
  user: { firstName: string; lastName: string; profession: string | null; experienceYears: number | null; germanLevel: string | null; drivingLicence: string | null };
  vacancyTitle: unknown;
  applicationStatus: ApplicationStatus;
  germanCertificate: boolean;
  /** Required documents of the candidate's case: accepted / total (null: no case or nothing required yet). */
  docs: { accepted: number; total: number; approved: boolean } | null;
  stage: string | null;
  introVideo: { id: string; durationSec: number | null; hasPoster: boolean } | null;
}

export const documentReadiness = (d: CompareFacts['docs']): number | null => {
  if (!d) return null;
  if (d.approved) return 100;
  if (!d.total) return null;
  return Math.max(0, Math.min(100, Math.round((d.accepted / d.total) * 100)));
};

/** Pure whitelist serializer: builds the output field by field, so nothing else can leak in. */
export const serializeCompareCandidate = (f: CompareFacts) => ({
  applicationId: f.applicationId,
  name: anonymisedName(f.user),
  vacancy: f.vacancyTitle,
  profession: f.user.profession,
  experienceYears: f.user.experienceYears,
  germanLevel: f.user.germanLevel,
  germanCertificate: f.germanCertificate,
  drivingLicence: f.user.drivingLicence,
  documentReadiness: documentReadiness(f.docs),
  stage: f.stage,
  applicationStatus: f.applicationStatus,
  introVideo: f.introVideo,
});

export const parseCompareIds = (raw: unknown): string[] => {
  const ids = [...new Set(String(raw ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
  if (ids.length < COMPARE_MIN || ids.length > COMPARE_MAX || ids.some((i) => !/^[A-Za-z0-9_-]{6,64}$/.test(i))) throw badRequest('COMPARE_NEEDS_2_TO_3');
  return ids;
};

/** Loads the facts of the given applications of this company; an id that is not one of its visible applications → null. */
export const loadCompare = async (companyId: string, ids: string[]) => {
  const apps = await prisma.vacancyApplication.findMany({
    where: { id: { in: ids }, vacancy: { companyId }, AND: [employerVisibleWhere] },
    select: {
      id: true,
      status: true,
      userId: true,
      vacancyId: true,
      vacancy: { select: { title: true } },
      user: { select: { firstName: true, lastName: true, profession: true, experienceYears: true, germanLevel: true, drivingLicence: true } },
    },
  });
  if (apps.length !== ids.length) return null;
  const userIds = [...new Set(apps.map((a) => a.userId))];
  const [exams, videos] = await Promise.all([
    prisma.germanExam.findMany({ where: { userId: { in: userIds }, OR: [{ passed: true }, { status: 'PASSED' }] }, select: { userId: true } }),
    prisma.skillVideo.findMany({
      where: { ...employerVideoWhere(companyId), userId: { in: userIds }, skill: 'intro' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, userId: true, durationSec: true, posterName: true },
    }),
  ]);
  const passed = new Set(exams.map((e) => e.userId));
  const out: ReturnType<typeof serializeCompareCandidate>[] = [];
  for (const id of ids) {
    const a = apps.find((x) => x.id === id)!;
    const c = await caseForEmployer(a.userId, { vacancyId: a.vacancyId });
    let docs: CompareFacts['docs'] = null;
    let stage: string | null = null;
    if (c) {
      const [reqs, caseRow, progress] = await Promise.all([
        prisma.documentRequirement.findMany({ where: { caseId: c.id, required: true }, select: { documents: { select: { status: true } } } }),
        prisma.case.findUnique({ where: { id: c.id }, select: { status: true } }),
        visaProgressForCase(c.id),
      ]);
      docs = { accepted: reqs.filter((r) => itemState(r.documents) === 'accepted').length, total: reqs.length, approved: caseRow?.status === 'APPROVED' };
      stage = progress?.currentStep ?? null;
    }
    const v = videos.find((x) => x.userId === a.userId);
    out.push(
      serializeCompareCandidate({
        applicationId: a.id,
        user: a.user,
        vacancyTitle: a.vacancy.title,
        applicationStatus: a.status,
        germanCertificate: passed.has(a.userId),
        docs,
        stage,
        introVideo: v ? { id: v.id, durationSec: v.durationSec, hasPoster: !!v.posterName } : null,
      }),
    );
  }
  return out;
};
