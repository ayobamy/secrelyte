import './landing.css';
import { Faq } from '@/components/landing/faq';
import { inter, jetbrainsMono } from '@/components/landing/fonts';
import { Hero } from '@/components/landing/hero';
import { NextWorkflows } from '@/components/landing/next-workflows';
import { PricingSummary } from '@/components/landing/pricing-summary';
import { PrivateToday } from '@/components/landing/private-today';
import { RevealOnScroll } from '@/components/landing/reveal-on-scroll';
import { SecurityArchitecture } from '@/components/landing/security-architecture';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

/**
 * Promoted v5.3 Landing Page implementing Figma `Marketing Website - Production (v5.3)`
 * (`Landing / Desktop (1440)` node 166:2868 and responsive variants 1920..320). Every planned
 * capability is explicitly labelled Next and separated from today's Live browser vault.
 */
export default function Home() {
  return (
    <div
      className={`landing ${inter.variable} ${jetbrainsMono.variable} relative flex min-h-full flex-col bg-base text-ink`}
    >
      <SiteHeader />
      <main id="content" className="flex-1">
        <Hero />
        <PrivateToday />
        <SecurityArchitecture />
        <NextWorkflows />
        <PricingSummary />
        <Faq />
      </main>
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}
