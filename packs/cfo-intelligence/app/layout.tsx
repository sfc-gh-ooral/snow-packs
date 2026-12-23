import type { Metadata } from 'next';
import { Azeret_Mono, Hanken_Grotesk, Spectral } from 'next/font/google';
import './globals.css';
import Shell from '@/components/Shell';
import SnowPacksContact from '@/components/SnowPacksContact'; // [snow-packs:contact]

const hanken = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-hanken', display: 'swap' });
const spectral = Spectral({ subsets: ['latin'], weight: ['500', '600'], variable: '--font-spectral', display: 'swap' });
const azeret = Azeret_Mono({ subsets: ['latin'], variable: '--font-azeret', display: 'swap' });

export const metadata: Metadata = {
  title: 'CFO Intelligence: Snowflake example',
  description: 'One source of truth for P&L, balance sheet and budget versus actual across entities, with AI-drafted variance commentary. Synthetic data.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${spectral.variable} ${azeret.variable}`}>
      <body><Shell>{children}</Shell><SnowPacksContact /></body>
    </html>
  );
}
