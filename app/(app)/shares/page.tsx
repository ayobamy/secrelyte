import { SharesApp } from '@/components/shares-app';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default function SharesPage() {
  return <SharesApp />;
}
