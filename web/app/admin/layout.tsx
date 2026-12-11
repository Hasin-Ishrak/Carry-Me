import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Dispatch board',
  description: 'Assign riders, review the network and clear intake exceptions.',
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
