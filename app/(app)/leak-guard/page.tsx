import type { Metadata } from 'next';
import { LeakGuardApp } from '@/components/leak-guard-app';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';

export const metadata: Metadata = {
  title: 'Leak guard · Secrelyte',
  description:
    'Exact-match zero-knowledge leak guard for git pre-commit, Claude Code, and Codex hooks.',
};

export default function LeakGuardPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-l-bg text-ink">
      <SiteHeader variant="app" current="leak-guard" sticky />
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        <LeakGuardApp />
      </main>
      <div className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <SiteFooter />
      </div>
    </div>
  );
}
