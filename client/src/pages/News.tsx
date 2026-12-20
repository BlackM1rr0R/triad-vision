import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { PageHero } from '@/components/layout/PageHero';
import { Stagger, StaggerItem } from '@/components/motion';
import { PostCard } from '@/components/cards';
import { PageLoader } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import type { PostSummary } from '@/lib/types';
import { usePageTitle } from '@/lib/usePageTitle';
import { NewsletterSignup } from '@/components/newsletter/NewsletterSignup';

export default function News() {
  const { t } = useTranslation();
  usePageTitle(t('news.pageTitle'));
  const { data, isLoading } = useQuery({
    queryKey: ['posts'],
    queryFn: async () => (await api.get<{ posts: PostSummary[] }>('/public/posts')).data.posts,
  });
  return (
    <>
      <PageHero title={t('news.pageTitle')} subtitle={t('news.title')} image="https://images.unsplash.com/photo-1467269204594-9661b134dd2b?auto=format&fit=crop&w=2000&q=70" />
      <section className="section">
        <div className="container-x">
          {isLoading ? (
            <PageLoader />
          ) : (
            <Stagger className="grid-cards cards-balanced [--cols:1] md:[--cols:2] lg:[--cols:3]">
              {data?.map((p, i) => (
                <StaggerItem key={p.id}>
                  <PostCard post={p} priority={i === 0} />
                </StaggerItem>
              ))}
            </Stagger>
          )}
          {/* Monthly newsletter sign-up (double opt-in, server lib/newsletter). */}
          <NewsletterSignup className="mx-auto mt-12 max-w-xl" />
        </div>
      </section>
    </>
  );
}
