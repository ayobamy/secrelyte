import { RequestSubmit } from '@/components/request-submit';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function ClientRequestPage(context: { params: Promise<{ token: string }> }) {
  const { token: slug } = await context.params;
  return <RequestSubmit slug={slug} />;
}
