import { AccountSettings } from '@/components/account-settings';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default function AccountPage() {
  return <AccountSettings />;
}
