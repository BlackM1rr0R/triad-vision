import { Router } from 'express';
import { prisma } from '../db.js';
import { limiter, parse } from '../lib/http.js';
import { isOpen, openVacancyWhere, publicVacancy } from '../lib/vacancies.js';
import { placesFor } from '../lib/vacancyPlaces/service.js';
import { computePlaces } from '../lib/vacancyPlaces/places.js';
import { answersSchema, rankVacancies } from '../lib/jobMatch/score.js';

/**
 * "Sizə uyğun iş" quiz — mounted at /api/job-match (public, no login):
 *   POST /  { area, experience, german, family, region, start } → { items: [{ score, reasons, vacancy }], total }
 * Only OPEN vacancies with a free place (same rule as the job board), serialised with the public vacancy shape
 * (the employer's name is never included). Nothing is stored: no answers, no IP. Matching: lib/jobMatch/score.ts.
 */
export const jobMatchRouter = Router();

const matchLimiter = limiter({ windowMs: 60 * 1000, limit: 30 });

jobMatchRouter.post('/', matchLimiter, async (req, res) => {
  const answers = parse(answersSchema, req.body);
  const rows = await prisma.vacancy.findMany({
    where: openVacancyWhere(),
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    take: 500,
    include: { company: { select: { name: true, logo: true } }, visaCategory: { select: { slug: true, title: true, visaLabel: true, germanLevel: true } } },
  });
  const active = rows.filter((v) => isOpen(v));
  const places = await placesFor(active);
  const ranked = rankVacancies(answers, active, (id) => places.get(id)?.free ?? 0);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    items: ranked.map((r) => ({ score: r.score, reasons: r.reasons, vacancy: { ...publicVacancy(r.vacancy), ...(places.get(r.vacancy.id) ?? computePlaces(r.vacancy, 0)), active: true } })),
    total: ranked.length,
  });
});
