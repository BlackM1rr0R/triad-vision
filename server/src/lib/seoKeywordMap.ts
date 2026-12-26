import { CAREER_COPY } from './careerPages/content/index.js';
import { CAREER_LOCALES } from './careerPages/types.js';
import { SEO_LOCALES, type SeoLocale } from './seoCatalogue.js';

/**
 * Keyword → page map (no cannibalisation): every target search term belongs to exactly ONE page per language.
 * Owner notation: a site path without language prefix ("/visas", "/for/cook", "/ausbildung/koch") or "guide:<key>"
 * (a guide, whose slug differs per language). Human-readable table: docs/seo-keyword-map.md.
 *
 * Two sources:
 *  - HEAD_TERMS below: the head terms of the static pages and the guides. A page's <title> starts with its own
 *    term; where two pages share the first words, the longer term decides (e.g. ru "работа в германии" →
 *    /for-workers, "работа в германии для азербайджанцев" → the guide). tests/unit/seoKeywordMap.test.ts checks
 *    that the longest head term at the start of every static and guide title is owned by that page.
 *  - The `keywords` of the career pages (profession hubs /for/<slug>, Ausbildung pages /ausbildung/<slug>,
 *    lib/careerPages/content): the long-tail terms of those pages. The jobs intent ("… vacancies", "… jobs") belongs
 *    to the hub, the training intent ("… Ausbildung") to the Ausbildung page, "diploma recognition of <profession>"
 *    to the profession recognition guide, generic "Blue Card" terms to /blue-card-check and the Blue Card guide.
 *
 * Use: before writing a new page or guide, look up its target term here; if another page owns it, strengthen that
 * page (or pick a longer, distinct term) instead of competing with it. Keyword tracker (Admin → Google axtarış
 * nəticələri): track the head terms below; `keywordOwner` tells which page should rank for a tracked keyword.
 */
export const HEAD_TERMS: Record<SeoLocale, Record<string, string>> = {
  az: {
    'almaniyada vakansiyalar': '/jobs',
    'almaniyada iş': 'guide:jobs-azerbaijan',
    'almaniyada iş elanları': '/jobs/germany',
    'almaniyada işçi olmaq': '/for-workers',
    'almaniyada iş etiketi': '/workplace-etiquette',
    'almaniya iş vizası': 'guide:work-visa',
    'almaniya iş vizası növləri': '/visas',
    'almaniya iş vizası üçün sənədlər': 'guide:visa-documents',
    'tlscontact bakı': 'guide:visa-appointment-baku',
    'alman vizası üçün sənəd siyahısı': '/visa-document-checklist',
    'almaniya ixtisaslı işçi vizası': 'guide:skilled-worker-visa',
    'almaniyada sürücü işi': 'guide:driver-jobs',
    'almaniyada tir sürücüsü': '/for/truck-driver',
    'almaniyada tibb bacısı': '/for/nurse',
    'almaniyada tibb bacısı işi': 'guide:pflege',
    'almaniyada ausbildung': 'guide:ausbildung',
    'ausbildung peşələri': '/ausbildung',
    'almaniyada diplomun tanınması': 'guide:anerkennung',
    'diplomun tanınması yoxlaması': '/anerkennung',
    'almaniya mavi kart': 'guide:blue-card',
    'mavi kart': '/blue-card-check',
    'chancenkarte xal kalkulyatoru': '/chancenkarte-calculator',
    'almaniya imkan kartı': 'guide:chancenkarte',
    'almaniya maaş kalkulyatoru': '/salary-calculator',
    'almaniyada maaşlar və vergilər': 'guide:salary-net',
    'almaniyada real maaşlar': '/real-salaries',
    'almaniya şəhərləri': '/cities',
    'almaniyada yaşamaq üçün aylıq xərclər': 'guide:living-costs',
    'almaniyaya ailə birləşməsi': 'guide:familiennachzug',
  },
  ru: {
    'вакансии в германии': '/jobs',
    'работа в германии': '/for-workers',
    'работа в германии для азербайджанцев': 'guide:jobs-azerbaijan',
    'рабочая виза в германию': 'guide:work-visa',
    'виды рабочих виз в германию': '/visas',
    'документы на рабочую визу в германию': 'guide:visa-documents',
    'tlscontact баку': 'guide:visa-appointment-baku',
    'документы на визу в германию': '/visa-document-checklist',
    'виза квалифицированного специалиста': 'guide:skilled-worker-visa',
    'работа водителем в германии': 'guide:driver-jobs',
    'водитель в германии': '/for/truck-driver',
    'медсестра в германии': '/for/nurse',
    'работа медсестрой в германии': 'guide:pflege',
    'ausbildung в германии': 'guide:ausbildung',
    'профессии ausbildung': '/ausbildung',
    'подтверждение и признание диплома в германии': '/anerkennung',
    'признание диплома в германии': 'guide:anerkennung',
    'голубая карта ес': 'guide:blue-card',
    'голубая карта': '/blue-card-check',
    'калькулятор баллов chancenkarte': '/chancenkarte-calculator',
    'карта возможностей': 'guide:chancenkarte',
    'калькулятор налогов и зарплаты германия': '/salary-calculator',
    'зарплаты в германии': 'guide:salary-net',
    'реальные зарплаты в германии': '/real-salaries',
    'города германии': '/cities',
    'стоимость жизни в германии': 'guide:living-costs',
    'воссоединение семьи в германии': 'guide:familiennachzug',
  },
  de: {
    'stellenangebote in deutschland': '/jobs',
    'arbeiten in deutschland': '/for-workers',
    'arbeitsvisum deutschland': '/visas',
    'lkw-fahrer in deutschland': '/for/truck-driver',
    'pflege-jobs in deutschland': '/for/nurse',
    'pflegekraft in deutschland': 'guide:pflege',
    'ausbildung in deutschland': 'guide:ausbildung',
    'ausbildungsberufe für ausländer': '/ausbildung',
    'anerkennung ausländischer abschlüsse': 'guide:anerkennung',
    'anerkennungs-check': '/anerkennung',
    'blaue karte eu': 'guide:blue-card',
    'blaue karte gehaltsgrenze': '/blue-card-check',
    'chancenkarte punkterechner': '/chancenkarte-calculator',
    'chancenkarte': 'guide:chancenkarte',
    'brutto netto rechner': '/salary-calculator',
    'familiennachzug nach deutschland': 'guide:familiennachzug',
    'fachkräfte aus aserbaidschan einstellen': 'guide:employer-azerbaijan',
    'berufskraftfahrer aus drittstaaten einstellen': 'guide:employer-drivers',
    'pflegekräfte aus dem ausland einstellen': 'guide:employer-nursing',
    'azubis aus dem ausland gewinnen': 'guide:employer-apprentices',
    'beschleunigtes fachkräfteverfahren': 'guide:fast-track-81a',
  },
  en: {
    'jobs in germany': '/jobs',
    'work in germany': '/for-workers',
    'germany work visa': 'guide:work-visa',
    'german work visa types': '/visas',
    'tlscontact baku': 'guide:visa-appointment-baku',
    'truck driver jobs in germany': 'guide:driver-jobs',
    'truck driver in germany': '/for/truck-driver',
    'nurse in germany': '/for/nurse',
    'nursing jobs in germany': 'guide:pflege',
    'ausbildung in germany': 'guide:ausbildung',
    'ausbildung occupations': '/ausbildung',
    'diploma recognition in germany': 'guide:anerkennung',
    'diploma recognition check': '/anerkennung',
    'eu blue card germany': 'guide:blue-card',
    'eu blue card salary threshold': '/blue-card-check',
    'opportunity card points calculator': '/chancenkarte-calculator',
    'germany opportunity card': 'guide:chancenkarte',
    'salary calculator germany': '/salary-calculator',
    'cost of living in german cities': '/cities',
    'family reunification in germany': 'guide:familiennachzug',
    'hire skilled workers from azerbaijan': 'guide:employer-azerbaijan',
  },
  tr: {
    "almanya'da iş ilanları": '/jobs',
    "almanya'da iş": '/for-workers',
    "almanya'da iş yeri görgü kuralları": '/workplace-etiquette',
    "azerbaycanlılar için almanya'da iş": 'guide:jobs-azerbaijan',
    'almanya çalışma vizesi': 'guide:work-visa',
    'almanya çalışma vizesi türleri': '/visas',
    'almanya çalışma vizesi belgeleri': 'guide:visa-documents',
    'almanya vizesi belge kontrol listesi': '/visa-document-checklist',
    "almanya'da tır şoförü işi": 'guide:driver-jobs',
    "almanya'da tır şoförü": '/for/truck-driver',
    "almanya'da hemşire ilanları": '/for/nurse',
    "almanya'da hemşirelik": 'guide:pflege',
    "almanya'da ausbildung": 'guide:ausbildung',
    'ausbildung meslekleri': '/ausbildung',
    "almanya'da diploma denkliği": 'guide:anerkennung',
    'almanya diploma denkliği': '/anerkennung',
    'ab mavi kart almanya': 'guide:blue-card',
    'ab mavi kart': '/blue-card-check',
    'fırsat kartı puan hesaplama': '/chancenkarte-calculator',
    'almanya fırsat kartı': 'guide:chancenkarte',
    'almanya maaş hesaplama': '/salary-calculator',
    "almanya'da maaşlar": 'guide:salary-net',
    'almanya şehirleri': '/cities',
    "almanya'da yaşam maliyeti": 'guide:living-costs',
    'almanya aile birleşimi': 'guide:familiennachzug',
  },
  uk: {
    'вакансії в німеччині': '/jobs',
    'робота в німеччині': '/for-workers',
    'робота в німеччині для азербайджанців': 'guide:jobs-azerbaijan',
    'робоча віза до німеччини': 'guide:work-visa',
    'види робочих віз до німеччини': '/visas',
    'документи на робочу візу до німеччини': 'guide:visa-documents',
    'документи на візу до німеччини': '/visa-document-checklist',
    'робота водієм вантажівки в німеччині': 'guide:driver-jobs',
    'водій у німеччині': '/for/truck-driver',
    'медсестра в німеччині': '/for/nurse',
    'робота медсестрою в німеччині': 'guide:pflege',
    'ausbildung у німеччині': 'guide:ausbildung',
    'професії ausbildung': '/ausbildung',
    'визнання диплома в німеччині': 'guide:anerkennung',
    'підтвердження диплома в німеччині': '/anerkennung',
    'блакитна карта єс': 'guide:blue-card',
    'блакитна карта': '/blue-card-check',
    'калькулятор балів chancenkarte': '/chancenkarte-calculator',
    'карта можливостей німеччини': 'guide:chancenkarte',
    'податковий калькулятор німеччини': '/salary-calculator',
    'зарплати в німеччині': 'guide:salary-net',
    'міста німеччини': '/cities',
    'вартість життя в німеччині': 'guide:living-costs',
  },
};

/** Comparable form of a search term / title: lower case, one apostrophe, dotless ı = i, single spaces. */
export const normalizeTerm = (s: string) =>
  s
    .normalize('NFC')
    .replace(/[’‘`´]/g, "'")
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/i̇/g, 'i')
    .replace(/\s+/g, ' ')
    .trim();

/** Every target term of a language with its owner page(s): head terms + career page keywords. */
export const keywordOwners = (lng: SeoLocale): Map<string, string[]> => {
  const out = new Map<string, string[]>();
  const add = (term: string, page: string) => {
    const k = normalizeTerm(term);
    const pages = out.get(k) ?? [];
    if (!pages.includes(page)) pages.push(page);
    out.set(k, pages);
  };
  for (const [term, page] of Object.entries(HEAD_TERMS[lng])) add(term, page);
  if ((CAREER_LOCALES as readonly string[]).includes(lng)) {
    const copy = CAREER_COPY[lng as (typeof CAREER_LOCALES)[number]];
    for (const [slug, hub] of Object.entries(copy.hubs)) for (const k of hub.keywords) add(k, `/for/${slug}`);
    for (const [slug, page] of Object.entries(copy.ausbildung)) for (const k of page.keywords) add(k, `/ausbildung/${slug}`);
  }
  return out;
};

/** The page that targets a keyword (any language when none is given), or null when the keyword is not mapped. */
export const keywordOwner = (keyword: string, lng?: SeoLocale): { lng: SeoLocale; page: string } | null => {
  const k = normalizeTerm(keyword);
  for (const l of lng ? [lng] : SEO_LOCALES) {
    const pages = keywordOwners(l).get(k);
    if (pages?.length) return { lng: l, page: pages[0] };
  }
  return null;
};

/**
 * The longest head term at the start of a title (word boundary), or null: "Almaniyada iş 2026: …" → "almaniyada iş",
 * "Almaniyada işçi olmaq" → "almaniyada işçi olmaq" (not "almaniyada iş").
 */
export const leadingHeadTerm = (title: string, lng: SeoLocale): string | null => {
  const t = normalizeTerm(title);
  let best: string | null = null;
  for (const term of Object.keys(HEAD_TERMS[lng]).map(normalizeTerm)) {
    if (!t.startsWith(term)) continue;
    const next = t.charAt(term.length);
    if (next && /[\p{L}\p{N}]/u.test(next)) continue;
    if (!best || term.length > best.length) best = term;
  }
  return best;
};
