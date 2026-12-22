import { RequestsApp } from '@/components/requests-app';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default function RequestsPage() {
  return <RequestsApp />;
}
