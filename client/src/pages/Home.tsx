import { lazy, startTransition, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Repeat } from 'lucide-react';
import { Hero } from '@/components/home/Hero';
import { SuccessTicker } from '@/components/home/SuccessTicker'; // anonymised recent successes, client-only after idle (hidden without data)
import { StatsBar } from '@/components/home/StatsBar';
import { HomeCounters } from '@/components/home/HomeCounters';
import {
  AudienceSection,
  AusbildungSection,
  CtaSection,
  FaqSection,
  NewsSection,
  ProcessSection,
  ServicesSection,
  SamplesSection,
  WhySection,
} from '@/components/home/Sections';
// Real vacancies (same source as /jobs; deactivated ones after the open ones); the visa cards when there are none.
import { HomeVacanciesSection } from '@/components/vacancyActive/HomeVacancies';
// Success stories + partner logos in one block right after the vacancies (replaces the separate partners / testimonials sections).
import { TrustSection } from '@/components/home/TrustSection';
import { HomeReviews } from '@/components/home/HomeReviews'; // published client reviews (3 cards → /stories)
import { usePageTitle } from '@/lib/usePageTitle';
import { AUDIENCE_PATH, useAudience, type Audience } from '@/lib/audience';
import { smoothScrollTo } from '@/lib/smoothScroll';
import { isHydrating } from '@/lib/ssr';
import { ProfessionPicker } from '@/components/tools/ProfessionPicker';

// Germany placement map: own chunk, renders nothing when hidden by the admin or empty.
const PlacementMapSection = lazy(() => import('@/components/growth/PlacementMap').then((m) => ({ default: m.PlacementMapSection })));
// Baku → Germany scroll journey and the live numbers board: one own chunk (text + SVG only, below the fold).
const BakuJourney = lazy(() => import('@/components/life/home').then((m) => ({ default: m.BakuJourney })));
const LiveNumbers = lazy(() => import('@/components/life/home').then((m) => ({ default: m.LiveNumbers })));
// Baku ↔ Berlin clock + weather, German phrase of the day, 3D globe of our workers: one own chunk (the WebGL
// globe itself is a further chunk, loaded only when its section comes into view).
const WorldBand = lazy(() => import('@/components/world/home').then((m) => ({ default: m.WorldBand })));
const GlobeSection = lazy(() => import('@/components/world/home').then((m) => ({ default: m.GlobeSection })));
/** Same box as WorldBand (components/world/WorldBand.tsx) while its chunk loads after a client-side navigation. */
const WorldBandPlaceholder = () => (
  <div className="py-8 sm:py-10" aria-hidden>
    <div className="container-x grid gap-4 md:grid-cols-2 md:gap-6">
      <div className="min-h-[22rem] rounded-3xl bg-sunken sm:min-h-[20rem]" />
      <div className="min-h-[22rem] rounded-3xl bg-sunken sm:min-h-[20rem]" />
    </div>
  </div>
);
// Start-date calculator call-out (below the fold): own chunk, so its copy module (pagesGrowthPlus, ~50 KB)
// is not part of the home page's first download.
const CalculatorTeaser = lazy(() => import('@/components/growth/CalculatorTeaser').then((m) => ({ default: m.CalculatorTeaser })));
// The audience view (after "Who are you?"): own chunk, fetched only once a visitor has chosen.
const AudienceHome = lazy(() => import('@/components/audience/AudienceHome'));

/** Strip above the audience view: what is shown, switch to the other audience, back to everything. */
const AudienceBar = ({ audience, onChoose }: { audience: Audience; onChoose: (a: Audience | null) => void }) => {
  const { t } = useTranslation();
  const other: Audience = audience === 'worker' ? 'employer' : 'worker';
  return (
    <div className="border-b border-line bg-sunken">
      <div className="container-x flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold text-ink" aria-live="polite">
          {t(audience === 'worker' ? 'siteNav.home.showingWorker' : 'siteNav.home.showingEmployer')}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" onClick={() => onChoose(other)} className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-link hover:underline">
            <Repeat className="size-4" aria-hidden />
            {t(other === 'worker' ? 'siteNav.home.switchToWorker' : 'siteNav.home.switchToEmployer')}
          </button>
          <button type="button" onClick={() => onChoose(null)} className="inline-flex min-h-9 items-center text-muted hover:text-ink hover:underline">
            {t('siteNav.home.showAll')}
          </button>
          <Link to={AUDIENCE_PATH[audience]} className="inline-flex min-h-9 items-center gap-1 font-semibold text-ink hover:text-link">
            {t('siteNav.home.fullPage')} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
};

/**
 * First visit (or "show everything"): both audiences. Order: what a worker came for (vacancies), why to trust us
 * (stories + partners), how it works, then the details.
 */
const NeutralHome = () => (
  <>
    <HomeVacanciesSection />
    <TrustSection />
    <HomeReviews />
    <ProcessSection />
    <Suspense fallback={null}>
      <CalculatorTeaser />
    </Suspense>
    <ServicesSection />
    <AudienceSection />
    <SamplesSection />
    <WhySection />
    <Suspense fallback={null}>
      <GlobeSection />
      <BakuJourney />
      <LiveNumbers where="home" />
      <PlacementMapSection where="home" />
    </Suspense>
    <AusbildungSection />
    <FaqSection />
    <NewsSection />
    <CtaSection />
  </>
);

/**
 * Whether the sections below the hero are rendered. Server-rendered pages (lib/ssr.ts) contain the whole home:
 * true from the start on the server and while the browser hydrates that markup (same tree, no mismatch). A
 * client-only render (SPA navigation to the home page) renders them one frame after the first paint, as an
 * interruptible transition, so the hero is not held back by the whole page rendering in one long task.
 * (The snap rails of the sections no longer scroll themselves at layout — .mobile-rail in index.css — which
 * used to stop Chrome from recording the LCP of a server-rendered home page.)
 */
const useAfterFirstPaint = () => {
  const [ready, setReady] = useState(isHydrating);
  useEffect(() => {
    if (ready) return;
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => startTransition(() => setReady(true)));
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, []);
  return ready;
};

export default function Home() {
  const { t } = useTranslation();
  usePageTitle(t('nav.home'));
  const [audience, setAudience] = useAudience();
  const rest = useAfterFirstPaint();

  const choose = (a: Audience | null) => {
    setAudience(a);
    // Bring the visitor to the content that just changed (below the hero and the stats).
    requestAnimationFrame(() => {
      const el = document.getElementById('home-content');
      if (el) smoothScrollTo(el, { offset: -72 });
    });
  };

  return (
    <>
      <Hero audience={audience} onChoose={choose} />
      <StatsBar />
      <HomeCounters />
      <SuccessTicker />
      <Suspense fallback={<WorldBandPlaceholder />}>
        <WorldBand />
      </Suspense>
      {/* 'I am a …': profession hubs (/for/<slug>) for every audience. */}
      <section className="container-x py-8 sm:py-10">
        <ProfessionPicker />
      </section>
      <div id="home-content" className="scroll-mt-16">
        {/* Until then, hold the space so the footer never flashes up into view. */}
        {!rest ? (
          <div className="min-h-screen" aria-hidden />
        ) : audience ? (
          <>
            <AudienceBar audience={audience} onChoose={choose} />
            <Suspense fallback={<div className="min-h-[60vh]" />}>
              <AudienceHome audience={audience} />
            </Suspense>
          </>
        ) : (
          <NeutralHome />
        )}
      </div>
    </>
  );
}
