import { Router, type Request } from 'express';
import { assertCaseInScope } from '../../lib/access/api.js';
import { audit } from '../../lib/audit.js';
import { badRequest, parse } from '../../lib/http.js';
import { presetForPurpose, singleAnyImage, storeCmsUpload } from '../../lib/publicImages.js';
import { caseStoryInputSchema, getCaseStory, publishCaseStory, saveCaseStory, unpublishCaseStory, withdrawCaseStory } from '../../lib/caseStories/service.js';

/**
 * Success story of a case (lib/caseStories), mounted on the admin router; access area "content" (routeMap) plus
 * the staff member's case scope. Every write is audited (consent stamps included).
 *   GET  /cases/:id/story            story + prefill + publish blockers
 *   PUT  /cases/:id/story            save draft / consent record (live story re-synced or taken offline)
 *   POST /cases/:id/story/publish    publish (409 STORY_NOT_PUBLISHABLE { blockers })
 *   POST /cases/:id/story/unpublish  back to draft (off the site)
 *   POST /cases/:id/story/withdraw   client withdrew consent: off the site, media and consent flags cleared
 *   POST /cases/:id/story/photo      portrait upload (re-encoded, EXIF/GPS stripped; lib/publicImages avatar preset)
 */
export const adminCaseStoriesRouter = Router();

const caseId = async (req: Request) => {
  const id = String(req.params.id);
  await assertCaseInScope(req.user!, id);
  return id;
};

adminCaseStoriesRouter.get('/cases/:id/story', async (req, res) => {
  res.json(await getCaseStory(await caseId(req)));
});

adminCaseStoriesRouter.put('/cases/:id/story', async (req, res) => {
  const id = await caseId(req);
  const r = await saveCaseStory(id, parse(caseStoryInputSchema, req.body), req.user!.id);
  await audit(req, 'CASE_STORY_SAVED', id, {
    status: r.story.status,
    consentStamped: r.consentStamped,
    scope: { quote: r.story.consentQuote, photo: r.story.consentPhoto, video: r.story.consentVideo, fullName: r.story.consentFullName },
    ...(r.wasPublished && r.story.status !== 'PUBLISHED' ? { takenOffline: true } : {}),
  });
  res.json(r);
});

adminCaseStoriesRouter.post('/cases/:id/story/publish', async (req, res) => {
  const id = await caseId(req);
  const story = await publishCaseStory(id, req.user!.id);
  await audit(req, 'CASE_STORY_PUBLISHED', id, { testimonialId: story.testimonialId, name: story.publicName });
  res.json({ story });
});

adminCaseStoriesRouter.post('/cases/:id/story/unpublish', async (req, res) => {
  const id = await caseId(req);
  const story = await unpublishCaseStory(id);
  await audit(req, 'CASE_STORY_UNPUBLISHED', id);
  res.json({ story });
});

adminCaseStoriesRouter.post('/cases/:id/story/withdraw', async (req, res) => {
  const id = await caseId(req);
  const story = await withdrawCaseStory(id, req.user!.id);
  await audit(req, 'CASE_STORY_CONSENT_WITHDRAWN', id);
  res.json({ story });
});

adminCaseStoriesRouter.post('/cases/:id/story/photo', async (req, res, next) => {
  await caseId(req);
  next();
}, singleAnyImage, async (req, res) => {
  if (!req.file) throw badRequest('FILE_REQUIRED');
  res.status(201).json(await storeCmsUpload(req.file, presetForPurpose('avatar')));
});
