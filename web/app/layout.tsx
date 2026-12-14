import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Barlow, IBM_Plex_Mono } from 'next/font/google';

import { Toaster } from '@/components/ui/sonner';

import './globals.css';

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-barlow',
  display: 'swap',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Carry Me \u00b7 Courier dispatch',
    template: '%s \u00b7 Carry Me',
  },
  description:
    'Carry Me dispatch desk for merchant intake, rider runs, and public waybill tracking.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${barlow.variable} ${plexMono.variable}`}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
