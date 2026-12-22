import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowUpRight, Briefcase, Building2, CalendarClock, Clock, Euro, Languages, MapPin, Users } from 'lucide-react';
import { fmtDate } from '@/components/admin/labels';
import { useJobLabels } from './labels';
import type { PublicVacancy } from './types';
import { useMorphSource } from '@/lib/viewTransition';
import { vacancyImageSrcSet, vacancyImages } from './images';
import { CompanyLogo } from './CompanyLogo';
import { PlacesBadge, PlacesBar } from '@/components/vacancyPlaces/PlacesBadge'; // "3 boş yer" / "Yer qalmayıb"
import { DeactivatedBadge, isDeactivated } from '@/components/vacancyActive/DeactivatedBadge'; // "Deaktiv — müraciət qəbul olunmur"

/**
 * Vacancy card on the public board. The title is the only link; its ::after covers the card, so the whole card is
 * clickable without wrapping other controls into the link. `action` (the compare switch) sits in the footer above it.
 */
/** `priority`: the first card of a list (likely the LCP image): loaded eagerly with high fetch priority. */
export const JobCard = ({ v, className, action, priority }: { v: PublicVacancy; className?: string; action?: ReactNode; priority?: boolean }) => {
  const { t } = useTranslation();
  const L = useJobLabels();
  const salary = L.salary(v.salaryMin, v.salaryMax);
  // The card grows into the vacancy page's hero and its title moves into the hero title (lib/viewTransition.ts).
  const morph = useMorphSource<HTMLElement>('job', v.slug);
  const cover = vacancyImages(v)[0];
  const off = isDeactivated(v);
  return (
    <article
      ref={morph.ref}
      {...morph.part('card')}
      className={clsx(
        'group card card-interactive relative flex h-full flex-col rounded-3xl p-5 sm:p-6',
        // Toned down without opacity: the text keeps its AA contrast.
        off && 'bg-canvas! shadow-none! grayscale-[60%]',
        className,
      )}
    >
      {/* Cover: the employer's photo (lazy, server -480 / -960 WebP variants) or a calm placeholder of the same
          16:9 box, so every card of a row has the same layout and nothing shifts while photos load. */}
      <div className="relative -mx-5 -mt-5 mb-4 aspect-[16/9] overflow-hidden rounded-t-3xl bg-sunken sm:-mx-6 sm:-mt-6">
        {cover ? (
          <img
            src={cover.url}
            srcSet={vacancyImageSrcSet(cover)}
            sizes="(min-width: 1280px) 400px, (min-width: 768px) 50vw, 100vw"
            width={cover.w ?? 1600}
            height={cover.h ?? 900}
            alt={cover.alt ?? ''}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : undefined}
            decoding="async"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <span className="grid size-full place-items-center bg-gradient-to-br from-primary/10 via-sunken to-highlight/15" aria-hidden>
            <Briefcase className="size-10 text-subtle" strokeWidth={1.4} />
          </span>
        )}
        <span className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-1.5">
          {v.sector && <span className="badge bg-card/95 text-ink shadow-sm">{L.sector(v.sector)}</span>}
          {off ? <DeactivatedBadge long /> : <PlacesBadge v={v} />}
        </span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 {...morph.part('title')} className="w-fit font-display text-lg leading-snug font-semibold break-words text-ink group-hover:text-link">
            <Link
              to={`/jobs/${v.slug}`}
              onClick={morph.onClick}
              className="outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-focus focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-canvas"
            >
              {L.title(v.title)}
            </Link>
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            {v.companyLogo && v.companyName ? (
              <CompanyLogo logo={v.companyLogo} name={v.companyName} className="size-7 rounded-md p-0.5" />
            ) : (
              <Building2 className="size-3.5 shrink-0" aria-hidden />
            )}
            <span className="truncate">{v.companyName ?? t('jobsArea.common.confidentialEmployer')}</span>
          </p>
        </div>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sunken text-ink transition-colors group-hover:bg-primary group-hover:text-primary-contrast" aria-hidden>
          <ArrowUpRight className="size-4" />
        </span>
      </div>
      {/* Salary first: it is what most visitors compare. */}
      {salary && (
        <p className="mt-3 flex flex-wrap items-baseline gap-x-1.5 font-display text-xl font-semibold text-ink">
          <Euro className="size-4 self-center text-muted" aria-hidden /> {salary}
          <span className="text-xs font-medium text-muted">{t('jobsArea.common.perMonth')}</span>
        </p>
      )}

      <ul className="mt-3 mb-4 grid grid-cols-1 gap-2 text-sm text-muted min-[400px]:grid-cols-2">
        {v.city && (
          <li className="flex min-w-0 items-center gap-2">
            <MapPin className="size-4 shrink-0 text-subtle" aria-hidden /> <span className="truncate">{v.city}</span>
          </li>
        )}
        <li className="flex min-w-0 items-center gap-2">
          <Languages className="size-4 shrink-0 text-subtle" aria-hidden />
          <span className="truncate">{v.germanLevel && v.germanLevel !== 'none' ? t('jobsArea.common.germanMin', { level: v.germanLevel }) : t('jobsArea.german.none')}</span>
        </li>
        {v.minExperience ? (
          <li className="flex min-w-0 items-center gap-2">
            <Clock className="size-4 shrink-0 text-subtle" aria-hidden /> <span className="truncate">{t('jobsArea.common.minExperience', { count: v.minExperience })}</span>
          </li>
        ) : null}
        {action && (
          <li className="flex min-w-0 items-center gap-2">
            <Briefcase className="size-4 shrink-0 text-subtle" aria-hidden /> <span className="truncate">{L.employmentType(v.employmentType)}</span>
          </li>
        )}
        {v.positions > 1 && v.free === undefined && (
          <li className="flex min-w-0 items-center gap-2">
            <Users className="size-4 shrink-0 text-subtle" aria-hidden /> <span className="truncate">{t('jobsArea.common.positions', { count: v.positions })}</span>
          </li>
        )}
      </ul>
      {!off && <PlacesBar v={v} className="mb-4" />}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
        {action ?? <span className="badge bg-sunken text-muted">{L.employmentType(v.employmentType)}</span>}
        {v.validThrough ? (
          <p className="flex items-center gap-1">
            <CalendarClock className="size-3.5" aria-hidden /> {t('jobsArea.common.closesOn', { date: fmtDate(v.validThrough) })}
          </p>
        ) : v.datePosted ? (
          <p>{t('jobsArea.common.postedOn', { date: fmtDate(v.datePosted) })}</p>
        ) : null}
      </div>
    </article>
  );
};
