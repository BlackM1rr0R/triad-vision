import { z } from 'zod';
import type { CaseStory, Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { clearCache } from '../cache.js';
import { conflict, notFound } from '../http.js';
import { storyVideo } from '../seo.js';
import {
  consentChange,
  monthsToVisa,
  QUOTE_MAX,
  STORY_CONSENT_METHODS,
  STORY_CONSENT_VERSION,
  storyPublicName,
  storyPublishBlockers,
  type StoryForRules,
} from './rules.js';

/**
 * Success stories published from a case (staff, Case → Gəlişdən sonra → "Uğur hekayəsi"). The CaseStory row is
 * the consent record; while PUBLISHED a Testimonial (kind candidate) mirrors it, so the story appears wherever
 * the CMS testimonials do (home cards, /stories filters + map, VideoObject JSON-LD). Unpublish hides that row,
 * withdrawal deletes it and clears the media; the consent record (dates, who) stays for accountability.
 */

const LOCALES = ['az', 'de', 'en', 'ru'] as const;
const safeMedia = z.union([z.literal(''), z.string().trim().max(500).regex(/^(https:\/\/|\/uploads\/)[^\s"'<>]+$/)]);
const videoUrl = z.union([z.literal(''), z.string().trim().max(500).refine((v) => storyVideo(v) !== null, 'VIDEO_URL')]);
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const caseStoryInputSchema = z.object({
  quote: z.string().trim().max(QUOTE_MAX),
  locale: z.enum(LOCALES).default('az'),
  firstName: z.string().trim().min(1).max(80),
  lastName: optText(80),
  profession: optText(120),
  city: optText(80),
  monthsToVisa: z.number().int().min(1).max(60).nullable().optional(),
  photoUrl: safeMedia.optional().transform((v) => v || null),
  videoUrl: videoUrl.optional().transform((v) => v || null),
  posterUrl: safeMedia.optional().transform((v) => v || null),
  consent: z.object({
    /** Staff confirm that the client gave explicit consent (the record is stamped with who / when). */
    confirmed: z.boolean(),
    method: z.enum(STORY_CONSENT_METHODS).optional(),
    quote: z.boolean(),
    photo: z.boolean(),
    video: z.boolean(),
    fullName: z.boolean(),
    note: optText(500),
  }),
});
export type CaseStoryInput = z.infer<typeof caseStoryInputSchema>;

const rulesOf = (s: CaseStory): StoryForRules => s;

const view = (s: CaseStory | null) =>
  s
    ? {
        ...s,
        publicName: storyPublicName(s),
        blockers: storyPublishBlockers(rulesOf(s)),
      }
    : null;

/** Story of a case (or null) + prefill from the case and its client, for the staff panel. */
export const getCaseStory = async (caseId: string) => {
  const kase = await prisma.case.findUnique({
    where: { id: caseId },
    select: {
      id: true,
      status: true,
      profession: true,
      createdAt: true,
      decisionAt: true,
      client: { select: { id: true, firstName: true, lastName: true, locale: true } },
      vacancy: { select: { city: true } },
      arrivalPlan: { select: { housingCity: true } },
    },
  });
  if (!kase) throw notFound('CASE_NOT_FOUND');
  const story = await prisma.caseStory.findUnique({ where: { caseId } });
  const lang = String(kase.client.locale) as (typeof LOCALES)[number];
  return {
    caseStatus: kase.status,
    consentVersion: STORY_CONSENT_VERSION,
    story: view(story),
    suggestion: {
      firstName: kase.client.firstName,
      lastName: kase.client.lastName,
      profession: kase.profession,
      city: kase.arrivalPlan?.housingCity || kase.vacancy?.city || null,
      monthsToVisa: monthsToVisa(kase.createdAt, kase.decisionAt),
      locale: LOCALES.includes(lang) ? lang : 'az',
    },
  };
};

/** Testimonial fields of a published story (one language: the others fall back to it on the site). */
const testimonialData = (s: CaseStory) => {
  const l10n = (text: string) => Object.fromEntries(LOCALES.map((l) => [l, l === s.locale ? text : ''])) as Record<string, string>;
  return {
    quote: l10n(s.quote.trim()),
    author: l10n(storyPublicName(s)),
    role: l10n([s.profession, s.city].filter(Boolean).join(' · ')),
    kind: 'candidate',
    published: true,
    authorPhoto: s.consentPhoto ? s.photoUrl : null,
    videoUrl: s.consentVideo ? s.videoUrl : null,
    posterUrl: s.consentVideo ? s.posterUrl : null,
    profession: s.profession,
    city: s.city,
    country: 'AZ',
    monthsToVisa: s.monthsToVisa,
  } satisfies Prisma.TestimonialUncheckedCreateInput;
};

/** Writes the mirror Testimonial of a PUBLISHED story (create or update). */
const syncTestimonial = async (s: CaseStory) => {
  const data = testimonialData(s);
  if (s.testimonialId) {
    const exists = await prisma.testimonial.findUnique({ where: { id: s.testimonialId }, select: { id: true } });
    if (exists) {
      await prisma.testimonial.update({ where: { id: s.testimonialId }, data });
      return s.testimonialId;
    }
  }
  const t = await prisma.testimonial.create({ data: { ...data, sortOrder: 1000 } });
  return t.id;
};

/** Creates / updates the draft (and the live testimonial when published). Consent is stamped when confirmed. */
export const saveCaseStory = async (caseId: string, input: CaseStoryInput, staffId: string) => {
  const kase = await prisma.case.findUnique({ where: { id: caseId }, select: { id: true, clientId: true } });
  if (!kase) throw notFound('CASE_NOT_FOUND');
  const before = await prisma.caseStory.findUnique({ where: { caseId } });
  const c = input.consent;
  const scope = { consentQuote: c.quote, consentPhoto: c.photo, consentVideo: c.video, consentFullName: c.fullName };
  // Consent only grows with a fresh staff confirmation (stamped with who / when / how); narrowing needs none.
  const change = consentChange(before, c, c.confirmed);
  if (change === 'CONFIRMATION_REQUIRED') throw conflict('CONSENT_CONFIRMATION_REQUIRED');
  const newConsent = change.stamp;
  if (newConsent && !c.method) throw conflict('CONSENT_METHOD_REQUIRED');
  const data = {
    quote: input.quote,
    locale: input.locale,
    firstName: input.firstName,
    lastName: input.lastName,
    profession: input.profession,
    city: input.city,
    monthsToVisa: input.monthsToVisa ?? null,
    photoUrl: input.photoUrl,
    videoUrl: input.videoUrl,
    posterUrl: input.posterUrl,
    consentNote: c.note,
    ...scope,
    ...(newConsent
      ? { consentAt: new Date(), consentById: staffId, consentMethod: c.method!, consentVersion: STORY_CONSENT_VERSION, withdrawnAt: null, withdrawnById: null }
      : {}),
    ...(newConsent && before?.status === 'WITHDRAWN' ? { status: 'DRAFT' } : {}),
  };
  let story = before ? await prisma.caseStory.update({ where: { id: before.id }, data }) : await prisma.caseStory.create({ data: { ...data, caseId, clientId: kase.clientId } });
  if (story.status === 'PUBLISHED') {
    // A live story that no longer passes the rules goes back to draft instead of staying online.
    if (storyPublishBlockers(rulesOf(story)).length) story = await unpublish(story);
    else {
      await syncTestimonial(story);
      clearCache();
    }
  }
  return { story: view(story)!, consentStamped: newConsent, wasPublished: before?.status === 'PUBLISHED' };
};

const unpublish = async (s: CaseStory) => {
  if (s.testimonialId) await prisma.testimonial.updateMany({ where: { id: s.testimonialId }, data: { published: false } });
  clearCache();
  return prisma.caseStory.update({ where: { id: s.id }, data: { status: 'DRAFT' } });
};

const load = async (caseId: string) => {
  const s = await prisma.caseStory.findUnique({ where: { caseId } });
  if (!s) throw notFound('STORY_NOT_FOUND');
  return s;
};

export const publishCaseStory = async (caseId: string, staffId: string) => {
  const s = await load(caseId);
  const blockers = storyPublishBlockers(rulesOf(s));
  if (blockers.length) throw conflict('STORY_NOT_PUBLISHABLE', undefined, { blockers });
  const testimonialId = await syncTestimonial(s);
  const story = await prisma.caseStory.update({ where: { id: s.id }, data: { status: 'PUBLISHED', testimonialId, publishedAt: new Date(), publishedById: staffId } });
  clearCache();
  return view(story)!;
};

export const unpublishCaseStory = async (caseId: string) => view(await unpublish(await load(caseId)))!;

/** Client withdrew consent: off the site at once, media links cleared, consent flags off; the dates stay. */
export const withdrawCaseStory = async (caseId: string, staffId: string) => {
  const s = await load(caseId);
  if (s.testimonialId) await prisma.testimonial.deleteMany({ where: { id: s.testimonialId } });
  const story = await prisma.caseStory.update({
    where: { id: s.id },
    data: {
      status: 'WITHDRAWN',
      testimonialId: null,
      photoUrl: null,
      videoUrl: null,
      posterUrl: null,
      consentQuote: false,
      consentPhoto: false,
      consentVideo: false,
      consentFullName: false,
      withdrawnAt: new Date(),
      withdrawnById: staffId,
    },
  });
  clearCache();
  return view(story)!;
};

/** Account deletion: stories of the client and their published testimonials go. */
export const removeClientStories = async (clientId: string) => {
  const rows = await prisma.caseStory.findMany({ where: { clientId }, select: { testimonialId: true } });
  const ids = rows.map((r) => r.testimonialId).filter((x): x is string => !!x);
  if (ids.length) await prisma.testimonial.deleteMany({ where: { id: { in: ids } } });
  await prisma.caseStory.deleteMany({ where: { clientId } });
  if (rows.length) clearCache();
};
