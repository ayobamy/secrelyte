import Link from 'next/link';
import './app.css';
import { AuthShell } from '@/components/auth-shell';
import { inter, jetbrainsMono } from '@/components/landing/fonts';
import { SiteHeader } from '@/components/site-header';
import { ArrowDot, PRIMARY_BUTTON, QUIET_BUTTON } from '@/components/ui';

export default function NotFound() {
  return (
    <div
      className={`app-dark ${inter.variable} ${jetbrainsMono.variable} flex min-h-dvh flex-col bg-base font-inter text-ink`}
    >
      <AuthShell
        header={<SiteHeader variant="app" />}
        eyebrow="404"
        title="Not found."
        lead="Absent, or you are not meant to know it exists. Same response either way."
      >
        <div className="mx-auto flex max-w-[26rem] flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Link prefetch href="/" className={`${PRIMARY_BUTTON} sm:w-auto`}>
            Back to the home page
            <ArrowDot />
          </Link>
          <Link prefetch href="/vault" className={`${QUIET_BUTTON} shrink-0`}>
            Open your vault
          </Link>
        </div>
      </AuthShell>
    </div>
  );
}
