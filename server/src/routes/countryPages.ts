import { Router } from 'express';
import { limiter, notFound } from '../lib/http.js';
import { COUNTRY_PAGES_PUBLISHED, countriesHub, countryPage } from '../lib/countryPages/index.js';

/**
 * "International candidates" pages (lib/countryPages) — mounted at /api/countries, public, the same for everyone
 * (SSR query key 'countries'):
 *   GET /?lng=        the hub: countries with their page paths; 404 in a language without the copy (en, de, ru only)
 *   GET /:slug?lng=   one country page; 404 for an unknown country or a language without the copy
 * Both answer 404 while the pages are hidden (COUNTRY_PAGES_PUBLISHED).
 */
export const countryPagesRouter = Router();

const publicLimiter = limiter({ windowMs: 60 * 1000, limit: 120 });
const lngOf = (q: unknown) => (typeof q === 'string' ? q.slice(0, 5) : 'en');

countryPagesRouter.get('/', publicLimiter, (req, res) => {
  const hub = COUNTRY_PAGES_PUBLISHED && countriesHub(lngOf(req.query.lng));
  if (!hub) throw notFound('PAGE_NOT_FOUND');
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.json(hub);
});

countryPagesRouter.get('/:slug', publicLimiter, (req, res) => {
  const page = COUNTRY_PAGES_PUBLISHED && countryPage(String(req.params.slug).slice(0, 40), lngOf(req.query.lng));
  if (!page) throw notFound('PAGE_NOT_FOUND');
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.json(page);
});
