import type { Metadata } from 'next';
import { AccountAction } from './AccountAction';

// The links in account emails (choose a password, confirm an email address) open this page.
export const metadata: Metadata = {
  title: 'Your account',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function AccountPage() {
  return <AccountAction />;
}
