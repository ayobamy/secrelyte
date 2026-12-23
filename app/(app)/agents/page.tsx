import type { Metadata } from 'next';
import { AgentGrantsApp } from '@/components/agent-grants-app';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Agent grants · Secrelyte',
  description:
    'Scoped, expiring credential leases for CLI tools and AI agents without exposing plaintext values.',
};

export default function AgentGrantsPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-l-bg text-ink">
      <SiteHeader variant="app" current="agents" sticky />
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        <AgentGrantsApp />
      </main>
      <div className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <SiteFooter />
      </div>
    </div>
  );
}
