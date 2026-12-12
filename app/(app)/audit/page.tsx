import { AuditTimeline } from '@/components/audit-timeline';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default function AuditPage() {
  return <AuditTimeline />;
}
