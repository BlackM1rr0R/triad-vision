import { useId } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { currentSiteLocale } from '@/i18n';
import { TOPIC_HEADINGS, TOPIC_LINKS, type TopicGroup } from '@/lib/topicLinks';

const LinkList = ({ group, headingClass }: { group: TopicGroup; headingClass: string }) => {
  const lng = currentSiteLocale();
  const id = useId();
  return (
    <nav aria-labelledby={id} className="min-w-0">
      <h2 id={id} className={headingClass}>
        {TOPIC_HEADINGS[lng][group]}
      </h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {TOPIC_LINKS[lng][group].map(([to, label]) => (
          <li key={to}>
            <Link to={to} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition hover:border-primary hover:text-link sm:min-h-9">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};

/** Links to the guides / profession pages of the given topics (lib/topicLinks.ts). Groups without links are left out. */
export const TopicLinks = ({ groups, className = 'section-sm' }: { groups: TopicGroup[]; className?: string }) => {
  const shown = groups.filter((g) => TOPIC_LINKS[currentSiteLocale()][g].length > 0);
  if (!shown.length) return null;
  return (
    <section className={className}>
      <div className={clsx('container-x grid gap-8', shown.length > 1 && 'lg:grid-cols-2 lg:gap-12')}>
        {shown.map((g) => (
          <LinkList key={g} group={g} headingClass="font-display text-xl font-semibold text-ink sm:text-2xl" />
        ))}
      </div>
    </section>
  );
};
