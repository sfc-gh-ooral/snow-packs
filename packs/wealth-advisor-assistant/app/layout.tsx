import type { Metadata } from 'next';
import './globals.css';
import Shell from '@/components/Shell';
import SnowPacksContact from '@/components/SnowPacksContact'; // [snow-packs:contact]

export const metadata: Metadata = {
  title: 'Wealth Advisor Assistant: Snowflake example',
  description: 'Next best actions, client prep, and an AI coach scoped to each advisor’s own clients. Synthetic data.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Shell>{children}</Shell><SnowPacksContact /></body>
    </html>
  );
}
