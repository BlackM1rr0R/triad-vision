import { cached } from './cache.js';
import { SEO_LOCALES, SITE_NAME, STATIC_PAGES, textIn, TOOL_GROUPS, type SeoLocale, type ToolGroupKey } from './seoCatalogue.js';
import { guideTools, orderGuidesForTool } from './seoLinks.js';
import {
  collapse,
  escapeHtml as e,
  guidesInLanguage,
  indexable,
  JOB_LABELS,
  jobRegion,
  liveJobs,
  localizedPath,
  pick,
  pickList,
  requestTarget,
  resolvePage,
  type SeoData,
} from './seo.js';
import { guidePath, renderGuide, type GuideRow } from './guides/service.js';
import { compareContent } from './compare/visaCompare.js';
import { findJobLanding, jobLandings, jobLandingTexts, landingOfJob, parseJobLandingPath, relatedLandings, type JobLanding } from './jobLandings.js';
import { studyDetailBody, studyDetailSlug, studyListBody } from './study/seo.js';
import { glossaryListBody, glossaryTermBody, glossaryTermOfPath } from './glossary/seo.js';
import { hubOfPath } from './professionHubs.js';
import { landingMoreLinks } from './jobLandingLinks.js';
import { careerBody, careerIndexLinks } from './careerPages/seo.js';
import { isCareerDetailPath } from './careerPages/index.js';
import { countryBody } from './countryPages/seo.js'; // /countries, /countries/:slug
import { CHANGES_PATH, changes2027Body } from './changes2027/seo.js';

/*
 * Crawlable page body ("SSR-lite") for search engines and link previews that do not run JavaScript.
 *
 * Caddy includes GET /__seo/body?path=… into <div id="root"> of index.html (deploy/Caddyfile). The fragment is
 * plain semantic HTML built from the CMS content and the SEO catalogue: site navigation, breadcrumbs, the h1,
 * intro text, the page's key lists (visa types, services, guides, jobs, news…) and a footer with name, address
 * and phone. React does not hydrate it: createRoot() replaces the children of #root on its first render, and
 * index.html hides the block as soon as JavaScript runs (html.js .ssr), so visitors never see it flash.
 * Private and unknown paths get an empty body. Everything is escaped; output is cached with the SEO data.
 */

type Labels = Record<
  'nav' | 'breadcrumb' | 'visas' | 'services' | 'guides' | 'news' | 'jobs' | 'events' | 'faq' | 'requirements' | 'documents' | 'features' | 'steps' | 'related' | 'contents' | 'updated' | 'cta' | 'eligibility' | 'languages' | 'phone' | 'email' | 'hours' | 'more',
  string
>;

/** Heading of the profession guides on /anerkennung. */
const BY_PROFESSION: Record<SeoLocale, string> = {
  az: 'Peşələr üzrə bələdçilər',
  de: 'Ratgeber nach Beruf',
  en: 'Guides by profession',
  ru: 'Гиды по профессиям',
  tr: 'Mesleğe göre rehberler',
  uk: 'Посібники за професіями',
};

const L: Record<SeoLocale, Labels> = {
  az: {
    nav: 'Əsas menyu', breadcrumb: 'Naviqasiya yolu', visas: 'Viza növləri', services: 'Xidmətlər', guides: 'Bələdçilər', news: 'Son xəbərlər',
    jobs: 'Açıq vakansiyalar', events: 'Yaxın tədbirlər', faq: 'Tez-tez verilən suallar', requirements: 'Tələblər', documents: 'Sənədlər',
    features: 'Nələr daxildir', steps: 'Necə işləyir', related: 'Digər bələdçilər', contents: 'Mündəricat', updated: 'Son yenilənmə',
    cta: 'Pulsuz məsləhətə yazılın', eligibility: 'Viza testindən keçin', languages: 'Dillər', phone: 'Telefon', email: 'E-poçt', hours: 'İş saatları', more: 'Ətraflı',
  },
  de: {
    nav: 'Hauptnavigation', breadcrumb: 'Brotkrümelnavigation', visas: 'Visumarten', services: 'Leistungen', guides: 'Ratgeber', news: 'Aktuelle News',
    jobs: 'Offene Stellen', events: 'Nächste Veranstaltungen', faq: 'Häufige Fragen', requirements: 'Voraussetzungen', documents: 'Unterlagen',
    features: 'Leistungsumfang', steps: 'So funktioniert es', related: 'Weitere Ratgeber', contents: 'Inhalt', updated: 'Zuletzt aktualisiert',
    cta: 'Kostenlose Beratung buchen', eligibility: 'Zum Visum-Check', languages: 'Sprachen', phone: 'Telefon', email: 'E-Mail', hours: 'Öffnungszeiten', more: 'Mehr erfahren',
  },
  en: {
    nav: 'Main navigation', breadcrumb: 'Breadcrumb', visas: 'Visa types', services: 'Services', guides: 'Guides', news: 'Latest news',
    jobs: 'Open jobs', events: 'Upcoming events', faq: 'Frequently asked questions', requirements: 'Requirements', documents: 'Documents',
    features: 'What is included', steps: 'How it works', related: 'More guides', contents: 'Contents', updated: 'Last updated',
    cta: 'Book a free consultation', eligibility: 'Take the visa check', languages: 'Languages', phone: 'Phone', email: 'E-mail', hours: 'Opening hours', more: 'Learn more',
  },
  ru: {
    nav: 'Главное меню', breadcrumb: 'Навигационная цепочка', visas: 'Виды виз', services: 'Услуги', guides: 'Гиды', news: 'Последние новости',
    jobs: 'Открытые вакансии', events: 'Ближайшие мероприятия', faq: 'Частые вопросы', requirements: 'Требования', documents: 'Документы',
    features: 'Что входит', steps: 'Как это работает', related: 'Другие гиды', contents: 'Содержание', updated: 'Обновлено',
    cta: 'Записаться на бесплатную консультацию', eligibility: 'Пройти подбор визы', languages: 'Языки', phone: 'Телефон', email: 'E-mail', hours: 'Часы работы', more: 'Подробнее',
  },
  tr: {
    nav: 'Ana menü', breadcrumb: 'Sayfa yolu', visas: 'Vize türleri', services: 'Hizmetler', guides: 'Rehberler', news: 'Son haberler',
    jobs: 'Açık pozisyonlar', events: 'Yaklaşan etkinlikler', faq: 'Sıkça sorulan sorular', requirements: 'Şartlar', documents: 'Belgeler',
    features: 'Neler dahil', steps: 'Nasıl işler', related: 'Diğer rehberler', contents: 'İçindekiler', updated: 'Son güncelleme',
    cta: 'Ücretsiz danışmanlık alın', eligibility: 'Vize testini yapın', languages: 'Diller', phone: 'Telefon', email: 'E-posta', hours: 'Çalışma saatleri', more: 'Ayrıntılar',
  },
  uk: {
    nav: 'Головне меню', breadcrumb: 'Навігаційний ланцюжок', visas: 'Види віз', services: 'Послуги', guides: 'Посібники', news: 'Останні новини',
    jobs: 'Відкриті вакансії', events: 'Найближчі заходи', faq: 'Часті запитання', requirements: 'Вимоги', documents: 'Документи',
    features: 'Що входить', steps: 'Як це працює', related: 'Інші посібники', contents: 'Зміст', updated: 'Оновлено',
    cta: 'Записатися на безкоштовну консультацію', eligibility: 'Пройти підбір візи', languages: 'Мови', phone: 'Телефон', email: 'E-mail', hours: 'Години роботи', more: 'Докладніше',
  },
};

/** Job detail labels: monthly gross salary, employment type, other vacancies. */
const JL: Record<SeoLocale, { salary: string; month: string; type: Record<string, string>; more: string }> = {
  az: { salary: 'Maaş', month: '€ aylıq (brutto)', type: { FULL_TIME: 'Tam ştat', PART_TIME: 'Yarım ştat', SEASONAL: 'Mövsümi iş', AUSBILDUNG: 'Ausbildung (peşə təhsili)' }, more: 'Digər vakansiyalar' },
  de: { salary: 'Gehalt', month: '€ brutto im Monat', type: { FULL_TIME: 'Vollzeit', PART_TIME: 'Teilzeit', SEASONAL: 'Saisonarbeit', AUSBILDUNG: 'Ausbildung' }, more: 'Weitere Stellen' },
  en: { salary: 'Salary', month: '€ gross per month', type: { FULL_TIME: 'Full-time', PART_TIME: 'Part-time', SEASONAL: 'Seasonal', AUSBILDUNG: 'Ausbildung (vocational training)' }, more: 'More jobs' },
  ru: { salary: 'Зарплата', month: '€ брутто в месяц', type: { FULL_TIME: 'Полная занятость', PART_TIME: 'Частичная занятость', SEASONAL: 'Сезонная работа', AUSBILDUNG: 'Ausbildung (профобучение)' }, more: 'Другие вакансии' },
  tr: { salary: 'Maaş', month: '€ brüt / ay', type: { FULL_TIME: 'Tam zamanlı', PART_TIME: 'Yarı zamanlı', SEASONAL: 'Sezonluk', AUSBILDUNG: 'Ausbildung (meslek eğitimi)' }, more: 'Diğer ilanlar' },
  uk: { salary: 'Зарплата', month: '€ брутто на місяць', type: { FULL_TIME: 'Повна зайнятість', PART_TIME: 'Часткова зайнятість', SEASONAL: 'Сезонна робота', AUSBILDUNG: 'Ausbildung (профнавчання)' }, more: 'Інші вакансії' },
};

/** Heading of the profession × city links on /jobs (lib/jobLandings.ts). */
const LANDINGS_HEADING: Record<SeoLocale, string> = {
  az: 'Peşə və şəhər üzrə vakansiyalar',
  de: 'Stellen nach Beruf und Stadt',
  en: 'Jobs by profession and city',
  ru: 'Вакансии по профессиям и городам',
  tr: 'Meslek ve şehre göre ilanlar',
  uk: 'Вакансії за професіями та містами',
};

const LANGUAGE_NAMES: Record<SeoLocale, string> = { az: 'Azərbaycan', de: 'Deutsch', en: 'English', ru: 'Русский', tr: 'Türkçe', uk: 'Українська' };

// Same structure as the site header (For workers, For employers, Visas, Guides, Contact + Tools) and footer.
const NAV = ['/for-workers', '/for-employers', '/visas', '/guides', '/contact', '/tools'];
const TOOLS = ['/path-finder', '/uygunluq-testi', '/eligibility', '/compare-visas', '/chancenkarte-calculator', '/blue-card-check', '/salary-calculator', '/cost-calculator', '/budget', '/life-in-germany', '/payslip-explained', '/german-apartment', '/residence-card-explained', '/shortage-barometer', '/tax-refund-calculator', '/shift-pay-calculator', '/driving-time-calculator', '/work-schedule-check', '/tax-class-chooser', '/employer-cost-calculator', '/rent-check', '/real-salaries', '/health-insurance-comparison', '/emergency-wallpaper', '/holiday-planner', '/changes-2027', '/grade-converter', '/anerkennung', '/when-in-germany', '/calculator', '/cities', '/weekend-trips', '/map', '/azerbaijan-in-germany', '/tools'];
const FOOTER = ['/jobs', '/ausbildung', '/study', '/glossary', '/services', '/packages', '/cooperation', '/partners', '/stories', '/events', '/news', '/faq', '/booking', '/about', '/impressum', '/privacy', '/accessibility'];
/** Links of the employer landing page besides its services. */
const EMPLOYER_LINKS = ['/cooperation', '/employer-guide-azerbaijan', '/employers/register', '/partners', '/stories', '/booking'];

/** Labels of the audience / tools sections (home, /for-workers, /for-employers, /tools). */
const AL: Record<SeoLocale, { who: string; stories: string; groups: Record<ToolGroupKey, string> }> = {
  az: { who: 'Siz kimsiniz?', stories: 'Rəylər', groups: { eligibility: 'Mən uyğunammı?', costs: 'Pul və vergilər', plan: 'Köçü planla', life: 'Almaniyada həyat', learn: 'Alman dili və məşqlər', employers: 'İşəgötürənlər üçün', explore: 'Kəşf et və oxu' } },
  de: { who: 'Wer sind Sie?', stories: 'Stimmen', groups: { eligibility: 'Komme ich infrage?', costs: 'Geld und Steuern', plan: 'Umzug planen', life: 'Leben in Deutschland', learn: 'Deutsch lernen und üben', employers: 'Für Arbeitgeber', explore: 'Entdecken und nachlesen' } },
  en: { who: 'Who are you?', stories: 'Testimonials', groups: { eligibility: 'Am I eligible?', costs: 'Money and taxes', plan: 'Plan the move', life: 'Life in Germany', learn: 'Learn German and practise', employers: 'For employers', explore: 'Explore and read' } },
  ru: { who: 'Кто вы?', stories: 'Отзывы', groups: { eligibility: 'Подхожу ли я?', costs: 'Деньги и налоги', plan: 'Планирование переезда', life: 'Жизнь в Германии', learn: 'Немецкий язык и тренажёры', employers: 'Для работодателей', explore: 'Узнать и почитать' } },
  tr: { who: 'Siz kimsiniz?', stories: 'Görüşler', groups: { eligibility: 'Uygun muyum?', costs: 'Para ve vergiler', plan: 'Taşınmayı planla', life: "Almanya'da yaşam", learn: 'Almanca ve alıştırmalar', employers: 'İşverenler için', explore: 'Keşfet ve oku' } },
  uk: { who: 'Хто ви?', stories: 'Відгуки', groups: { eligibility: 'Чи підходжу я?', costs: 'Гроші й податки', plan: 'Планування переїзду', life: 'Життя в Німеччині', learn: 'Німецька мова й тренажери', employers: 'Для роботодавців', explore: 'Дізнатися й почитати' } },
};

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => collapse(p))
    .filter(Boolean)
    .map((p) => `<p>${e(p)}</p>`)
    .join('');

const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>` : '');

const section = (heading: string, inner: string) => (inner ? `<section><h2>${e(heading)}</h2>${inner}</section>` : '');

const asRecord = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export const renderBody = (rawPath: string, data: SeoData): string => {
  const { path, lng } = requestTarget(rawPath, null);
  const page = resolvePage(path, lng, data);
  if (!page.index) return '';
  const t = L[lng];
  const href = (p: string, l: SeoLocale = lng) => e(localizedPath(p, l));
  const link = (p: string, label: string, l: SeoLocale = lng) => `<a href="${href(p, l)}">${e(label)}</a>`;
  const staticLabel = (p: string) => (STATIC_PAGES[p] ? textIn(STATIC_PAGES[p].name, lng) : p);
  const linkList = (paths: string[]) => `<ul>${paths.filter((p) => STATIC_PAGES[p]).map((p) => `<li>${link(p, staticLabel(p))}</li>`).join('')}</ul>`;
  const h1 = collapse(page.title.replace(/ \| Triad Vision$/, ''));

  // Language versions of this exact page (guides: each language's own slug).
  const alt =
    page.alternates === undefined
      ? Object.fromEntries(SEO_LOCALES.map((l) => [l, path]))
      : page.alternates === null
        ? {}
        : page.alternates;
  const languages = SEO_LOCALES.filter((l) => alt[l])
    .map((l) => `<li><a href="${href(alt[l] as string, l)}" hreflang="${l}" lang="${l}">${e(LANGUAGE_NAMES[l])}</a></li>`)
    .join('');

  const out: string[] = [];
  out.push(
    `<header><p><a href="${href('/')}"><strong>${e(SITE_NAME)}</strong></a></p>`,
    `<nav aria-label="${e(t.nav)}">${linkList(NAV)}</nav>`,
    languages ? `<nav aria-label="${e(t.languages)}"><ul>${languages}</ul></nav>` : '',
    '</header>',
    '<main>',
  );
  if (page.crumbs.length) {
    out.push(`<nav aria-label="${e(t.breadcrumb)}"><ol>${page.crumbs.map((c, i) => `<li>${i === page.crumbs.length - 1 ? e(c.name) : link(c.path, c.name)}</li>`).join('')}</ol></nav>`);
  }

  const visas = indexable(data.visas);
  const services = indexable(data.services);
  const posts = indexable(data.posts);
  const jobs = liveJobs(data);
  const guides = guidesInLanguage(data, lng);
  const visaList = () =>
    `<ul>${visas.map((v) => `<li>${link(`/visas/${v.slug}`, collapse(pick(v.title, lng)))}${v.visaLabel ? ` (${e(v.visaLabel)})` : ''} — ${e(collapse(pick(v.summary, lng)))}</li>`).join('')}</ul>`;
  const serviceList = (items = services) => `<ul>${items.map((s) => `<li>${link(`/services/${s.slug}`, collapse(pick(s.title, lng)))} — ${e(collapse(pick(s.summary, lng)))}</li>`).join('')}</ul>`;
  const guideList = (items: GuideRow[]) =>
    `<ul>${items.map((g) => `<li>${link(guidePath(g.slug), g.title, g.locale as SeoLocale)} — ${e(g.description)}</li>`).join('')}</ul>`;
  const postList = (n: number) =>
    `<ul>${posts.slice(0, n).map((p) => `<li>${link(`/news/${p.slug}`, collapse(pick(p.title, lng)))} <time datetime="${p.publishedAt.toISOString().slice(0, 10)}">${p.publishedAt.toISOString().slice(0, 10)}</time></li>`).join('')}</ul>`;
  const jobList = (n: number) =>
    `<ul>${jobs.slice(0, n).map((j) => `<li>${link(`/jobs/${j.slug}`, collapse(pick(j.title, lng)))}${j.city ? ` — ${e(j.city)}` : ''}</li>`).join('')}</ul>`;
  const eventList = () =>
    `<ul>${(data.events ?? []).map((ev) => `<li>${link(`/events/${ev.slug}`, collapse(pick(ev.title, lng)))} <time datetime="${ev.startsAt.toISOString()}">${ev.startsAt.toISOString().slice(0, 10)}</time></li>`).join('')}</ul>`;
  const cta = `<p>${link('/booking', t.cta)} · ${link('/eligibility', t.eligibility)}</p>`;
  // Audience pages: services for that audience (Service.audience = all | candidate | company) and testimonials of that kind.
  const audienceServices = (kind: 'candidate' | 'company') => services.filter((s) => !s.audience || s.audience === 'all' || s.audience === kind);
  const quotes = (kind: 'candidate' | 'company') => {
    const items = (data.testimonials ?? []).filter((x) => x.kind === kind).slice(0, 6);
    return items.length
      ? `<ul>${items.map((x) => `<li><blockquote>${e(collapse(pick(x.quote, lng)))}</blockquote><p>${e([collapse(pick(x.author, lng)), collapse(pick(x.role, lng))].filter(Boolean).join(' · '))}</p></li>`).join('')}</ul>`
      : '';
  };

  // Profession × city landing pages (lib/jobLandings.ts) and the links to them.
  const landingLinks = (items: JobLanding[]) => `<ul>${items.map((x) => `<li>${link(x.path, jobLandingTexts(x, lng, null).linkLabel)}</li>`).join('')}</ul>`;
  const lp = parseJobLandingPath(path);
  const landing = lp ? findJobLanding(jobs, lp.citySlug, lp.professionSlug) : null;

  // A hand-written page under a content section (/jobs/germany) is not a detail slug.
  const detail = STATIC_PAGES[path] ? null : /^\/(visas|services|news|jobs|events|guides)\/([^/]+)$/.exec(path);
  // Study programme page (lib/study/seo.ts).
  const studySlug = studyDetailSlug(path);
  const studyItem = studySlug ? (data.study ?? []).find((x) => x.slug === studySlug) : undefined;
  // Glossary term page (lib/glossary/seo.ts).
  const glossaryItem = glossaryTermOfPath(path);
  // Ausbildung occupation pages and city pages (lib/careerPages/seo.ts).
  const careerHtml = isCareerDetailPath(path) ? careerBody(path, lng, data, link) : null;
  // International candidates pages (lib/countryPages, en / de / ru).
  const countryHtml = countryBody(path, lng, link);
  if (landing) {
    const lt = jobLandingTexts(landing, lng, jobRegion(landing.city));
    const jl = JL[lng];
    const rel = relatedLandings(jobLandings(jobs), landing);
    const jobItem = (j: (typeof jobs)[number]) => {
      const amounts = [...new Set([j.salaryMin, j.salaryMax].filter((x): x is number => x != null))];
      const facts = [amounts.length ? `${amounts.map((x) => x.toLocaleString('de-DE')).join(' – ')} ${jl.month}` : '', jl.type[j.employmentType] ?? ''].filter(Boolean);
      return `<li>${link(`/jobs/${j.slug}`, collapse(pick(j.title, lng)))}${facts.length ? ` — ${e(facts.join(' · '))}` : ''}</li>`;
    };
    out.push(
      `<h1>${e(lt.h1)}</h1>`,
      ...lt.intro.map((x) => `<p>${e(x)}</p>`),
      section(lt.labels.jobs, `<ul>${landing.jobs.map(jobItem).join('')}</ul>`),
      rel.sameCity.length ? section(lt.labels.sameCity, landingLinks(rel.sameCity)) : '',
      rel.sameProfession.length ? section(lt.labels.sameProfession, landingLinks(rel.sameProfession)) : '',
      ((m) => (m.hub || m.cityPage ? section(m.heading, `<ul>${[m.hub, m.cityPage].flatMap((x) => (x ? [`<li>${link(x.path, x.label)}</li>`] : [])).join('')}</ul>`) : ''))(landingMoreLinks(landing, lng, jobs, data.cities)),
      `<p>${link('/jobs', lt.labels.allJobs)} · ${link('/booking', t.cta)}</p>`,
    );
  } else if (careerHtml) {
    out.push(...careerHtml);
  } else if (countryHtml) {
    out.push(...countryHtml, `<p>${link('/register', 'Triad Vision')} · ${link('/jobs', staticLabel('/jobs'))}</p>`);
  } else if (glossaryItem) {
    out.push(...glossaryTermBody(glossaryItem, lng, link), `<p>${link('/guides', staticLabel('/guides'))} · ${link('/booking', t.cta)}</p>`);
  } else if (studyItem) {
    out.push(...studyDetailBody(studyItem, data.study ?? [], lng, link), `<p>${link('/study', staticLabel('/study'))} · ${link('/booking', t.cta)}</p>`);
  } else if (detail) {
    const [, kind, slug] = detail;
    if (kind === 'visas') {
      const v = visas.find((x) => x.slug === slug)!;
      out.push(
        `<article><h1>${e(collapse(pick(v.title, lng)))}</h1>`,
        `<p>${e(collapse(pick(v.summary, lng)))}</p>`,
        paragraphs(pick(v.body, lng)),
        list(pickList(v.items, lng)),
        section(t.requirements, list(pickList(v.requirements, lng))),
        section(t.documents, list(pickList(v.documents, lng))),
      );
      const faq = Array.isArray(v.faq) ? (v.faq as { q?: unknown; a?: unknown }[]).map((f) => [collapse(pick(f?.q, lng)), pick(f?.a, lng)] as const).filter(([q, a]) => q && a) : [];
      if (faq.length) out.push(section(t.faq, faq.map(([q, a]) => `<h3>${e(q)}</h3>${paragraphs(a)}`).join('')));
      out.push(cta, '</article>', section(t.visas, visaList()));
    } else if (kind === 'services') {
      const s = services.find((x) => x.slug === slug)!;
      out.push(
        `<article><h1>${e(collapse(pick(s.title, lng)))}</h1>`,
        `<p>${e(collapse(pick(s.summary, lng)))}</p>`,
        paragraphs(pick(s.body, lng)),
        section(t.features, list(pickList(s.features, lng))),
        section(t.steps, pickList(s.steps, lng).length ? `<ol>${pickList(s.steps, lng).map((x) => `<li>${e(x)}</li>`).join('')}</ol>` : ''),
        cta,
        '</article>',
        section(t.services, serviceList()),
      );
    } else if (kind === 'news') {
      const p = posts.find((x) => x.slug === slug)!;
      out.push(
        `<article><h1>${e(collapse(pick(p.title, lng)))}</h1>`,
        `<p><time datetime="${p.publishedAt.toISOString()}">${p.publishedAt.toISOString().slice(0, 10)}</time> · ${e(SITE_NAME)}</p>`,
        `<p><strong>${e(collapse(pick(p.excerpt, lng)))}</strong></p>`,
        paragraphs(pick(p.body, lng)),
        '</article>',
        section(t.news, postList(6)),
      );
    } else if (kind === 'jobs') {
      const j = jobs.find((x) => x.slug === slug)!;
      const jl = JL[lng];
      const amounts = [...new Set([j.salaryMin, j.salaryMax].filter((x): x is number => x != null))];
      const facts = [
        amounts.length ? `${e(jl.salary)}: ${amounts.map((x) => x.toLocaleString('de-DE')).join(' – ')} ${e(jl.month)}` : '',
        jl.type[j.employmentType] ? e(jl.type[j.employmentType]) : '',
        j.city ? e(j.city) : '',
      ].filter(Boolean);
      // Other open vacancies (same city first) and the visa types: crawl paths between detail pages.
      const others = jobs.filter((x) => x.slug !== j.slug).sort((a, b) => Number(b.city === j.city) - Number(a.city === j.city)).slice(0, 6);
      const own = landingOfJob(jobs, j);
      out.push(
        `<article><h1>${e(collapse(pick(j.title, lng)))}${j.city ? ` — ${e(j.city)}` : ''}</h1>`,
        facts.length ? `<p>${facts.join(' · ')}</p>` : '',
        paragraphs(pick(j.description, lng)),
        section(JOB_LABELS[lng].requirements, list(pickList(j.requirements, lng))),
        section(JOB_LABELS[lng].benefits, list(pickList(j.benefits, lng))),
        `<p>${link('/jobs', staticLabel('/jobs'))}${own ? ` · ${link(own.path, jobLandingTexts(own, lng, null).linkLabel)}` : ''} · ${link('/booking', t.cta)}</p>`,
        '</article>',
        others.length ? section(jl.more, `<ul>${others.map((x) => `<li>${link(`/jobs/${x.slug}`, collapse(pick(x.title, lng)))}${x.city ? ` — ${e(x.city)}` : ''}</li>`).join('')}</ul>`) : '',
        section(t.visas, visaList()),
      );
    } else if (kind === 'events') {
      const ev = (data.events ?? []).find((x) => x.slug === slug)!;
      out.push(
        `<article><h1>${e(collapse(pick(ev.title, lng)))}</h1>`,
        `<p><time datetime="${ev.startsAt.toISOString()}">${ev.startsAt.toISOString().replace('T', ' ').slice(0, 16)} UTC</time>${ev.mode === 'ONLINE' ? ' · Online' : ev.address ? ` · ${e(collapse(ev.address))}` : ''}</p>`,
        paragraphs(pick(ev.description, lng)),
        '</article>',
        section(t.events, eventList()),
      );
    } else {
      const all = data.guides ?? [];
      const g = all.find((x) => x.locale === lng && x.slug === slug)!;
      const r = renderGuide(all, g);
      out.push(
        `<article><h1>${e(g.title)}</h1>`,
        `<p>${e(g.description)}</p>`,
        `<p>${e(t.updated)}: <time datetime="${r.updatedAt}">${r.updatedAt.slice(0, 10)}</time></p>`,
        r.toc.length ? `<nav aria-label="${e(t.contents)}"><ol>${r.toc.map((x) => `<li><a href="#${e(x.id)}">${e(x.text)}</a></li>`).join('')}</ol></nav>` : '',
        r.html, // rendered by lib/guides/markdown.ts: all source text escaped
        r.faq.length ? section(t.faq, r.faq.map((f) => `<h3>${e(f.q)}</h3><p>${e(f.a)}</p>`).join('')) : '',
        cta,
        '</article>',
        r.related.length ? section(t.related, `<ul>${r.related.map((x) => `<li><a href="${e(x.path)}">${e(x.title)}</a></li>`).join('')}</ul>`) : '',
        // The glossary of the German terms used in the guides.
        `<p>${link('/glossary', staticLabel('/glossary'))}</p>`,
        // The tools of this guide (lib/seoLinks.ts; the page shows the same box).
        section(staticLabel('/tools'), linkList(guideTools(g.key))),
      );
    }
  } else if (path.startsWith('/l/')) {
    out.push(`<h1>${e(h1)}</h1>`, `<p>${e(page.description)}</p>`, cta);
  } else if (path.startsWith('/ebook/')) {
    out.push(`<article><h1>${e(h1)}</h1>`, `<p>${e(page.description)}</p>`, '</article>', section(t.guides, guideList(guides)), cta);
  } else {
    out.push(`<h1>${e(h1)}</h1>`, `<p>${e(page.description)}</p>`);
    switch (path) {
      case '/':
        out.push(
          cta,
          // Both audiences stay crawlable on the home page (the SPA shows one after "Who are you?").
          section(AL[lng].who, `<ul>${['/for-workers', '/for-employers'].map((p) => `<li>${link(p, staticLabel(p))} — ${e(textIn(STATIC_PAGES[p].description, lng))}</li>`).join('')}</ul>`),
          section(t.visas, visaList()),
          section(t.services, serviceList()),
          section(t.guides, guideList(guides)),
          jobs.length ? section(t.jobs, jobList(8)) : '',
          posts.length ? section(t.news, postList(5)) : '',
          (data.events ?? []).length ? section(t.events, eventList()) : '',
        );
        break;
      case '/visas':
        out.push(visaList(), section(t.guides, guideList(guides)), cta);
        break;
      case '/for-workers':
        out.push(
          cta,
          section(t.services, serviceList(audienceServices('candidate'))),
          section(t.visas, visaList()),
          jobs.length ? section(t.jobs, jobList(8)) : '',
          section(AL[lng].stories, quotes('candidate')),
          section(t.guides, guideList(guides)),
        );
        break;
      case '/for-employers':
        out.push(
          section(t.services, serviceList(audienceServices('company'))),
          section(t.more, linkList(EMPLOYER_LINKS)),
          section(AL[lng].stories, quotes('company')),
          cta,
        );
        break;
      case '/tools':
        out.push(
          ...TOOL_GROUPS.map((g) =>
            section(AL[lng].groups[g.key], `<ul>${g.paths.filter((p) => STATIC_PAGES[p]).map((p) => `<li>${link(p, staticLabel(p))} — ${e(textIn(STATIC_PAGES[p].description, lng))}</li>`).join('')}</ul>`),
          ),
          cta,
        );
        break;
      case '/services':
        out.push(serviceList(), cta);
        break;
      case '/packages': {
        // Service packages: name, summary, price (VAT included) and what is included.
        const pkgs = data.packages ?? [];
        const price = (c: number, cur: string) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: cur }).format(c / 100).replace(/ /g, ' ');
        out.push(
          pkgs
            .map((p) => `<section><h2>${e(collapse(pick(p.title, lng)))}</h2><p>${e(collapse(pick(p.summary, lng)))}</p><p><strong>${e(price(p.priceCents, p.currency))}</strong></p>${section(t.features, list(pickList(p.features, lng)))}</section>`)
            .join(''),
          section(t.services, serviceList()),
          cta,
        );
        break;
      }
      case '/guides':
        out.push(guideList(guides), cta);
        break;
      case '/news':
        out.push(postList(50), section(t.guides, guideList(guides)));
        break;
      case '/jobs': {
        const landings = jobLandings(jobs);
        out.push(jobList(200), landings.length ? section(LANDINGS_HEADING[lng], landingLinks(landings.slice(0, 60))) : '', `<p>${link('/jobs/germany', staticLabel('/jobs/germany'))}</p>`, cta);
        break;
      }
      case '/glossary':
        out.push(...glossaryListBody(lng, link), `<p>${link('/guides', staticLabel('/guides'))} · ${link('/anerkennung', staticLabel('/anerkennung'))}</p>`, cta);
        break;
      case '/study':
        out.push(...studyListBody(data.study ?? [], lng, link), `<p>${link('/ausbildung', staticLabel('/ausbildung'))} · ${link('/anerkennung', staticLabel('/anerkennung'))}</p>`, cta);
        break;
      case '/events':
        out.push(eventList(), cta);
        break;
      case '/faq': {
        const faqs = data.faqs.map((f) => [collapse(pick(f.question, lng)), pick(f.answer, lng)] as const).filter(([q, a]) => q && a);
        out.push(faqs.map(([q, a]) => `<h2>${e(q)}</h2>${paragraphs(a)}`).join(''), cta);
        break;
      }
      case '/compare-visas': {
        if (!data.compareThresholds) {
          out.push(section(t.guides, guideList(guides)), cta);
          break;
        }
        const c = compareContent(lng, data.compareThresholds);
        const guideHref = (key: string) => {
          const g = guides.find((x) => x.key === key);
          return g ? link(guidePath(g.slug), g.title, g.locale as SeoLocale) : '';
        };
        out.push(
          `<p>${e(c.intro)}</p>`,
          `<table><caption>${e(c.caption)}</caption><thead><tr><th scope="col">${e(c.criterion)}</th>${c.routes.map((r) => `<th scope="col">${e(r.name)}</th>`).join('')}</tr></thead><tbody>`,
          c.criteria.map((k) => `<tr><th scope="row">${e(k.label)}</th>${c.routes.map((r) => `<td>${e(r.cells[k.key])}</td>`).join('')}</tr>`).join(''),
          '</tbody></table>',
          `<ul>${c.routes.map((r) => `<li>${e(r.name)}: ${[guideHref(r.guideKey), r.tool ? link(r.tool, staticLabel(r.tool)) : ''].filter(Boolean).join(' · ')}</li>`).join('')}</ul>`,
          section(t.faq, c.faq.map((f) => `<h3>${e(f.q)}</h3><p>${e(f.a)}</p>`).join('')),
          `<p><small>${e(c.disclaimer)}</small></p>`,
          cta,
        );
        break;
      }
      case '/stories': {
        const stories = (data.testimonials ?? []).filter((x) => x.kind === 'candidate' || x.videoUrl);
        out.push(
          stories.length
            ? `<ul>${stories
                .map((x) => {
                  const who = [collapse(pick(x.author, lng)), collapse(pick(x.role, lng)) || x.profession, x.city].filter(Boolean).join(' · ');
                  return `<li><blockquote>${e(collapse(pick(x.quote, lng)))}</blockquote><p>${e(who)}</p></li>`;
                })
                .join('')}</ul>`
            : '',
          cta,
        );
        break;
      }
      case '/ausbildung':
      case '/eligibility':
      case '/uygunluq-testi':
      case '/chancenkarte-calculator':
      case '/blue-card-check':
      case '/salary-calculator':
      case '/cities':
      case '/cost-calculator':
      case '/budget':
      case '/life-in-germany':
      case '/when-in-germany':
      case '/payslip-explained':
      case '/german-apartment':
      case '/residence-card-explained':
      case '/shortage-barometer':
      case '/tax-refund-calculator':
      case '/shift-pay-calculator':
      case '/driving-time-calculator':
      case '/work-schedule-check':
      case '/tax-class-chooser':
      case '/employer-cost-calculator':
      case '/rent-check':
      case '/real-salaries':
      case '/health-insurance-comparison':
      case '/emergency-wallpaper':
      case '/holiday-planner':
      case '/advent-calendar':
      case '/grade-converter':
      case '/calculator':
        // The guides of this tool first (lib/seoLinks.ts; the page shows them as "Related guides").
        out.push(section(t.guides, guideList(orderGuidesForTool(path, guides))), cta);
        break;
      case CHANGES_PATH:
        // Every 2027 change from the data freshness registry: table, one section per change, FAQ (lib/changes2027).
        out.push(...changes2027Body(lng, link), section(t.guides, guideList(orderGuidesForTool(path, guides))), cta);
        break;
      case '/anerkennung': {
        // Profession recognition guides first (anerkennung-koch, -arzt …, seed guideDrafts/professions), then the rest.
        const byProfession = guides.filter((g) => g.key.startsWith('anerkennung-'));
        out.push(
          byProfession.length ? section(BY_PROFESSION[lng], guideList(byProfession)) : '',
          section(t.guides, guideList(orderGuidesForTool(path, guides.filter((g) => !g.key.startsWith('anerkennung-'))))),
          cta,
        );
        break;
      }
      default: {
        // Profession hubs (/for/<slug>): the hub's tools, then the CTA.
        const hub = hubOfPath(path);
        if (hub) out.push(section(staticLabel('/tools'), linkList(hub.tools)), ...(careerBody(path, lng, data, link) ?? []), `<p>${link('/jobs', staticLabel('/jobs'))}</p>`);
        out.push(cta);
      }
    }
    // /ausbildung and /cities: links to the occupation and city pages (career languages).
    out.push(...careerIndexLinks(path, lng, data, link));
    if ((TOOLS.includes(path) && path !== '/tools') || path === '/' || path === '/for-workers') out.push(section(staticLabel('/tools'), linkList(TOOLS)));
  }
  out.push('</main>');

  // Footer with NAP (name, address, phone) from the contact settings.
  const contact = asRecord(data.settings.contact);
  const offices = Array.isArray(contact.offices) ? (contact.offices as Record<string, unknown>[]) : [];
  const nap: string[] = [`<p><strong>${e(SITE_NAME)}</strong></p>`];
  for (const o of offices) {
    if (typeof o?.address !== 'string') continue;
    const city = pick(o.city, lng);
    nap.push(`<address>${city ? `${e(city)}: ` : ''}${e(collapse(o.address))}</address>`);
  }
  const phone = typeof contact.phone === 'string' ? contact.phone : '';
  const email = typeof contact.email === 'string' ? contact.email : '';
  if (phone) nap.push(`<p>${e(t.phone)}: <a href="tel:${e(phone.replace(/[^\d+]/g, ''))}">${e(phone)}</a></p>`);
  if (email) nap.push(`<p>${e(t.email)}: <a href="mailto:${e(email)}">${e(email)}</a></p>`);
  const hours = pick(contact.hours, lng);
  if (hours) nap.push(`<p>${e(t.hours)}: ${e(hours)}</p>`);
  out.push(`<footer>${nap.join('')}<nav aria-label="${e(t.more)}">${linkList(FOOTER)}</nav></footer>`);

  return `<div class="ssr" lang="${lng}">${out.filter(Boolean).join('\n')}</div>`;
};

/** Body for a path, cached with the other SEO output (cleared on CMS writes). Unknown paths are not cached. */
export const getBody = async (rawPath: string, data: SeoData) => {
  const { path, lng } = requestTarget(rawPath, null);
  if (!resolvePage(path, lng, data).index) return '';
  return cached(`seo:body:${lng}:${path}`, async () => renderBody(rawPath, data));
};
