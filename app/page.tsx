import './landing.css';
import { AssistantSection } from '@/components/landing/assistant-section';
import { ComingNext } from '@/components/landing/coming-next';
import { Evidence } from '@/components/landing/evidence';
import { Faq } from '@/components/landing/faq';
import { inter } from '@/components/landing/fonts';
import { Guarantee } from '@/components/landing/guarantee';
import { Hero } from '@/components/landing/hero';
import { Limits } from '@/components/landing/limits';
import { LiveToday } from '@/components/landing/live-today';
import { RevealOnScroll } from '@/components/landing/reveal-on-scroll';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

/**
 * The landing page, as the Figma file draws it (Desktop Landing 1440, Mobile Landing 390):
 * the product in an app frame, the guarantee as one split instrument, the two steps that ship
 * today, the two that are Next, the assistant (Next), the tested evidence, the three sharpest
 * limits, then five questions and the light closing panel. /security holds the full proof,
 * all six limits and all nine answers. Every capability is labelled Live or Next.
 */
export default function Home() {
  return (
    <div className={`landing ${inter.variable} relative flex min-h-full flex-col bg-base text-ink`}>
      <SiteHeader />
      <main id="content" className="flex-1">
        <Hero />
        <Guarantee />
        <LiveToday />
        <ComingNext />
        <AssistantSection />
        <Evidence />
        <Limits />
        <Faq />
      </main>
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}
