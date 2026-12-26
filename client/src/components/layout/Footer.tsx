import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { m as motion } from 'framer-motion';
import { ArrowUpRight, Mail, MapPin, MessageSquareText, Phone } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useSiteContent } from '@/lib/content';
import { useL10n } from '@/lib/l10n';
import { openConsentSettings } from '@/lib/consent';
import { registerCopy } from '@/i18n';
import { cookieConsentCopy } from '@/i18n/cookieConsent';
import { siteNavCopy } from '@/i18n/siteNav';
import { platformFooterCopy } from '@/i18n/platformFooter';
import { getBrand } from '@/lib/brand';
import { adventPromoActive, berlinDay, changes2027PromoActive } from '@/lib/seasonal';
import { seasonalCopy } from '@/i18n/seasonal';
import { pagesWriteUs } from '@/i18n/pagesWriteUs';
import { COUNTRY_PAGE_LOCALES, COUNTRY_PAGES_PUBLISHED, pagesCountries } from '@/i18n/pagesCountries'; // international candidates (en / de / ru pages)
import { currentSiteLocale } from '@/i18n';
import { footerTopics, TOPIC_HEADINGS } from '@/lib/topicLinks';

registerCopy(seasonalCopy); // seasonal links (Advent calendar, changes 2027), shown only in their season
registerCopy(cookieConsentCopy); // "AGB" + "Cookie settings" links
registerCopy(siteNavCopy); // footer columns (also registered by the header)
registerCopy(platformFooterCopy); // small "platform for agencies" link (/platform)
registerCopy(pagesWriteUs); // "Bizə yazın" link to the single message form
registerCopy(pagesCountries); // "International candidates" link

const SocialIcon = ({ name }: { name: string }) => {
  const paths: Record<string, string> = {
    instagram: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm5 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm6-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
    facebook: 'M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8Z',
    linkedin: 'M4 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-2 6h4v12H2V9Zm7 0h4v1.7A4.5 4.5 0 0 1 17 9c3 0 5 2 5 6v6h-4v-6c0-1.7-.7-2.7-2.2-2.7S13 13.4 13 15v6H9V9Z',
    tiktok: 'M16 3c.4 2.4 1.9 4 4.5 4.2v3.4a8 8 0 0 1-4.5-1.4V15a6 6 0 1 1-6-6v3.5a2.5 2.5 0 1 0 2.5 2.5V3H16Z',
  };
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
      <path d={paths[name] ?? paths.instagram} />
    </svg>
  );
};

/** `href`: a full URL path outside the current language (the router basename), e.g. /en/countries from /az. */
type FooterLink = { to: string; label: string; href?: string };

const FooterColumn = ({ title, links }: { title: string; links: FooterLink[] }) => (
  <div>
    <h2 className="mb-4 font-sans text-xs font-semibold tracking-[0.14em] text-white/70 uppercase sm:mb-5">{title}</h2>
    <ul className="space-y-1 sm:space-y-3">
      {links.map((l) => (
        <li key={l.to}>
          {l.href ? (
            <a href={l.href} className="group inline-flex min-h-11 items-center gap-1 text-sm sm:min-h-8 text-white/80 transition hover:text-white hover:underline">
              {l.label}
              <ArrowUpRight className="size-3.5 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
            </a>
          ) : (
            <Link to={l.to} className="group inline-flex min-h-11 items-center gap-1 text-sm sm:min-h-8 text-white/80 transition hover:text-white hover:underline">
              {l.label}
              <ArrowUpRight className="size-3.5 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
            </Link>
          )}
        </li>
      ))}
    </ul>
  </div>
);

/** Footer legal links: 44 px tall rows on phones (fine print stays 12 px), inline from sm. */
const LEGAL = 'inline-flex min-h-11 items-center hover:text-white sm:min-h-0';

/** The legal links (shared by the full and the cabinet footer). */
const LegalLinks = ({ platform }: { platform?: boolean }) => {
  const { t } = useTranslation();
  return (
    <>
      <Link to="/privacy" className={LEGAL}>
        {t('footer.privacy')}
      </Link>
      <Link to="/impressum" className={LEGAL}>
        {t('footer.imprint')}
      </Link>
      <Link to="/agb" className={LEGAL}>
        {t('legalDocs.footer.terms')}
      </Link>
      <Link to="/cookies" className={LEGAL}>
        {t('siteNav.footer.cookiePolicy')}
      </Link>
      {/* Re-opens the cookie consent banner (components/legal/CookieConsent). */}
      <button type="button" onClick={openConsentSettings} className={LEGAL}>
        {t('legalDocs.footer.cookies')}
      </button>
      <Link to="/accessibility" className={LEGAL}>
        {t('a11y.statementLink')}
      </Link>
      {/* Product page of the platform for other agencies: owner's default brand only (never on a white-label site). */}
      {platform && getBrand().isDefault && (
        <Link to="/platform" className={LEGAL}>
          {t('platformLink.label')}
        </Link>
      )}
    </>
  );
};

/** Short footer of the client cabinet (/account): contact and the legal links only. The public site keeps `Footer`. */
export const CabinetFooter = () => {
  const { t } = useTranslation();
  const { data } = useSiteContent();
  const contact = data?.settings.contact;
  const link = 'inline-flex min-h-11 items-center gap-2 hover:text-white sm:min-h-8';
  return (
    <footer className="bg-navy-950 text-white" data-testid="cabinet-footer">
      <div className="container-x space-y-3 pt-6 pr-16 pb-8 text-xs text-white/70">
        <ul className="flex flex-wrap gap-x-6 text-sm text-white/80">
          {contact && (
            <>
              <li>
                <a href={`tel:${contact.phone.replace(/\s/g, '')}`} className={link}>
                  <Phone className="size-4 text-primary" aria-hidden /> {contact.phone}
                </a>
              </li>
              <li>
                <a href={`mailto:${contact.email}`} className={`${link} break-all`}>
                  <Mail className="size-4 shrink-0 text-primary" aria-hidden /> {contact.email}
                </a>
              </li>
            </>
          )}
          <li>
            <Link to="/contact#write-us" className={link}>
              <MessageSquareText className="size-4 text-primary" aria-hidden /> {t('writeUs.button')}
            </Link>
          </li>
        </ul>
        <div className="flex flex-col gap-x-6 gap-y-2 border-t border-white/10 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <nav aria-label={t('a11y.footerNav')} className="flex flex-wrap gap-x-5 sm:gap-y-2">
            <LegalLinks />
          </nav>
          <p>
            © {new Date().getFullYear()} {getBrand().name}
          </p>
        </div>
      </div>
    </footer>
  );
};

export const Footer = () => {
  const { t } = useTranslation();
  const { data } = useSiteContent();
  const { tr } = useL10n();
  const contact = data?.settings.contact;
  const social = data?.settings.social ?? {};

  // Every public page is reachable from here or from /tools (all calculators and checks).
  const workers: FooterLink[] = [
    { to: '/for-workers', label: t('siteNav.overview.worker.title') },
    { to: '/jobs', label: t('nav.jobs') },
    { to: '/visas', label: t('nav.visas') },
    { to: '/ausbildung', label: t('nav.ausbildung') },
    { to: '/study', label: t('siteNav.w.study') },
    { to: '/eligibility', label: t('nav.eligibility') },
    { to: '/packages', label: t('siteNav.footer.packages') },
    { to: '/events', label: t('nav.events') },
    { to: '/register', label: t('nav.apply') },
    { to: '/status', label: t('siteNav.footer.status') },
    // International candidates (Pakistan, India, Nigeria …): pages in en / de / ru; other languages open the English ones.
    ...(COUNTRY_PAGES_PUBLISHED
      ? [
          (COUNTRY_PAGE_LOCALES as readonly string[]).includes(currentSiteLocale())
            ? { to: '/countries', label: t('countriesNav.link') }
            : { to: '/en/countries', href: '/en/countries', label: t('countriesNav.link') },
        ]
      : []),
  ];
  const employers: FooterLink[] = [
    { to: '/for-employers', label: t('siteNav.overview.employer.title') },
    { to: '/services', label: t('nav.services') },
    { to: '/cooperation', label: t('siteNav.e.cooperation') },
    { to: '/cooperation#form', label: t('siteNav.e.request') },
    { to: '/employers/register', label: t('siteNav.e.register') },
    { to: '/partners', label: t('nav.partners') },
  ];
  const resources: FooterLink[] = [
    { to: '/guides', label: t('nav.guides') },
    { to: '/glossary', label: t('siteNav.footer.glossary') },
    { to: '/tools', label: t('siteNav.tools') },
    { to: '/news', label: t('nav.news') },
    { to: '/faq', label: t('nav.faq') },
    { to: '/map', label: t('nav.map') },
    { to: '/cities', label: t('nav.cities') },
  ];
  // Seasonal links (lib/seasonal.ts): the Advent calendar 15 Nov – 6 Jan, "changes 2027" until March 2027.
  const today = berlinDay();
  if (adventPromoActive(today)) resources.push({ to: '/advent-calendar', label: t('seasonal.advent') });
  if (changes2027PromoActive(today)) resources.push({ to: '/changes-2027', label: t('seasonal.changes') });
  const company: FooterLink[] = [
    { to: '/about', label: t('nav.about') },
    { to: '/stories', label: t('nav.stories') },
    { to: '/contact', label: t('nav.contact') },
    { to: '/booking', label: t('siteNav.book') },
    { to: '/login', label: t('nav.login') },
  ];

  return (
    <footer className="relative overflow-hidden bg-navy-950 text-white">
      <div className="absolute inset-x-0 top-0 flex h-1">
        <span className="flex-1 bg-az-blue" />
        <span className="flex-1 bg-az-red" />
        <span className="flex-1 bg-az-green" />
        <span className="flex-1 bg-black" />
        <span className="flex-1 bg-de-red" />
        <span className="flex-1 bg-de-gold" />
      </div>

      <div className="container-x relative grid grid-cols-2 gap-x-6 gap-y-10 pt-14 pb-10 sm:pt-20 sm:pb-12 md:grid-cols-4 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr] lg:gap-10">
        <div className="col-span-2 md:col-span-4 lg:col-span-1">
          <Logo light />
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/60">{t('footer.about')}</p>
          {contact && (
            <ul className="mt-6 space-y-1 text-sm text-white/75 sm:space-y-3">
              <li>
                <a href={`tel:${contact.phone.replace(/\s/g, '')}`} className="flex min-h-11 items-center gap-3 hover:text-white sm:min-h-0">
                  <Phone className="size-4 text-primary" /> {contact.phone}
                </a>
              </li>
              <li>
                <a href={`mailto:${contact.email}`} className="flex min-h-11 items-center gap-3 break-all hover:text-white sm:min-h-0">
                  <Mail className="size-4 shrink-0 text-primary" /> {contact.email}
                </a>
              </li>
              {contact.offices.map((o) => (
                <li key={o.address} className="flex gap-3 py-1.5 sm:py-0">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>
                    <strong className="block text-white">{tr(o.city)}</strong>
                    {o.address}
                  </span>
                </li>
              ))}
              <li>
                <Link to="/contact#write-us" className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 sm:mt-0 sm:min-h-9 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10">
                  {t('writeUs.button')}
                </Link>
              </li>
            </ul>
          )}
          <div className="mt-6 flex gap-2">
            {Object.entries(social).map(([name, url]) => (
              <motion.a
                key={name}
                href={url}
                target="_blank"
                rel="noreferrer"
                aria-label={name}
                className="grid size-11 place-items-center rounded-full border border-white/20 text-white/85 transition-colors hover:border-primary hover:bg-primary hover:text-primary-contrast"
              >
                <SocialIcon name={name} />
              </motion.a>
            ))}
          </div>
        </div>

        <FooterColumn title={t('siteNav.footer.workers')} links={workers} />
        <FooterColumn title={t('siteNav.footer.employers')} links={employers} />
        <FooterColumn title={t('siteNav.footer.resources')} links={resources} />
        <FooterColumn title={t('siteNav.footer.company')} links={company} />
      </div>

      {/* The guides people search for, with their search term as the link text (lib/topicLinks.ts). */}
      <nav aria-labelledby="footer-topics" className="container-x relative border-t border-white/10 py-6 sm:py-8">
        <h2 id="footer-topics" className="font-sans text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">
          {TOPIC_HEADINGS[currentSiteLocale()].popular}
        </h2>
        <ul className="mt-2 flex flex-wrap gap-x-5 sm:mt-3 sm:gap-y-1">
          {footerTopics(currentSiteLocale()).map(([to, label]) => (
            <li key={to}>
              <Link to={to} className="inline-flex min-h-11 items-center text-sm text-white/70 transition hover:text-white hover:underline sm:min-h-8">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="relative border-t border-white/10">
        <div className="container-x flex flex-col items-start justify-between gap-3 pt-6 pr-20 pb-24 text-left text-xs text-white/60 sm:flex-row sm:items-center sm:pr-24">
          <p>
            © {new Date().getFullYear()} {getBrand().name} · {getBrand().domain} · {t('footer.rights')}
          </p>
          {/* Honeypot for scrapers that ignore robots.txt (Disallow: /__trap/) and rel=nofollow: never shown, not
              focusable, hidden from assistive tech. Following it bans the IP for a day (server/src/lib/botPolicy.ts). */}
          <a href="/__trap/archive-index" rel="nofollow noindex" hidden aria-hidden="true" tabIndex={-1}>
            archive
          </a>
          <nav aria-label={t('a11y.footerNav')} className="flex flex-wrap gap-x-5 sm:justify-center sm:gap-y-2">
            <LegalLinks platform />
          </nav>
        </div>
      </div>
    </footer>
  );
};
