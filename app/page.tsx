import './landing.css';
import { AssistantSection } from '@/components/landing/assistant-section';
import { Faq } from '@/components/landing/faq';
import { Guarantee } from '@/components/landing/guarantee';
import { Hero } from '@/components/landing/hero';
import { HowItWorks } from '@/components/landing/how-it-works';
import { Proof } from '@/components/landing/proof';
import { RevealOnScroll } from '@/components/landing/reveal-on-scroll';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

/**
 * Six sections on the dark landing palette, each in its own shape: the product in an app frame,
 * the guarantee as an unframed split, how it works in tabs, the assistant (Next) as a centred
 * statement over two cards, proof and the three sharpest limits as open columns, then five
 * questions and the light closing panel. /security holds the full proof, limits and answers.
 * Every capability is labelled Live or Next.
 */
export default function Home() {
  return (
    <div className="landing relative flex min-h-full flex-col bg-base text-ink">
      <SiteHeader />
      <main id="content" className="flex-1">
        <Hero />
        <Guarantee />
        <HowItWorks />
        <AssistantSection />
        <Proof />
        <Faq />
      </main>
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}
