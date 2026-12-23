import type { Metadata } from 'next';
import { AgentGrantApprove } from '@/components/agent-grant-approve';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Approve agent grant · Secrelyte',
  description: 'Review and approve or deny a scoped agent credential lease.',
};

export default async function AgentGrantApprovePage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (
    <div className="flex min-h-dvh flex-col bg-l-bg text-ink">
      <SiteHeader variant="app" current="agents" sticky />
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center px-4 py-8 sm:px-6"
      >
        <AgentGrantApprove grantId={id} />
      </main>
      <div className="mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <SiteFooter />
      </div>
    </div>
  );
}
