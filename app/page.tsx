import './landing.css';
import { ClaudeSection } from '@/components/landing/claude-section';
import { Faq } from '@/components/landing/faq';
import { Guarantee } from '@/components/landing/guarantee';
import { Hero } from '@/components/landing/hero';
import { HowItWorks } from '@/components/landing/how-it-works';
import { Proof } from '@/components/landing/proof';
import { RevealOnScroll } from '@/components/landing/reveal-on-scroll';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

/**
 * Six sections, one job each, on the dark landing palette: the guarantee with the product
 * beneath it, the guarantee as one picture, how it works, Claude as the interface (Next),
 * proof and limits, then the FAQ and a closing call to action. Every capability is labelled
 * Live or Next.
 */
export default function Home() {
  return (
    <div className="landing relative flex min-h-full flex-col bg-base text-ink">
      <SiteHeader />
      <main id="content" className="flex-1">
        <Hero />
        <Guarantee />
        <HowItWorks />
        <ClaudeSection />
        <Proof />
        <Faq />
      </main>
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}
