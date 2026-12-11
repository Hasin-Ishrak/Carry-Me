import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Rider run',
  description: 'Work the assigned route sheet and update parcel status.',
};

export default function RiderLayout({ children }: { children: ReactNode }) {
  return children;
}
