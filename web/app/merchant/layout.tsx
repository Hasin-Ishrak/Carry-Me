import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Merchant console',
  description: 'Book consignments and review the daily close-out.',
};

export default function MerchantLayout({ children }: { children: ReactNode }) {
  return children;
}
