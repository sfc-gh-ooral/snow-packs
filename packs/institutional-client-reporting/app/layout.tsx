import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from 'next/font/google';
import { Shell } from '@/components/Shell';
import './globals.css';
import SnowPacksContact from '@/components/SnowPacksContact'; // [snow-packs:contact]

const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex-sans', display: 'swap' });
const serif = Newsreader({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-newsreader', display: 'swap' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-plex-mono', display: 'swap' });

export const metadata: Metadata = {
  title: 'Institutional Client Reporting',
  description: 'Performance, attribution, holdings and fee reporting for institutional clients, an AI-drafted quarterly letter, and delivery as a Snowflake share (synthetic data).',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body><Shell>{children}</Shell><SnowPacksContact /></body>
    </html>
  );
}
