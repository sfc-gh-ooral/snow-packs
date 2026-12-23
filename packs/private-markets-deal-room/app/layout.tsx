import type { Metadata } from 'next';
import { Hanken_Grotesk, Libre_Caslon_Text, Spline_Sans_Mono } from 'next/font/google';
import { Shell } from '@/components/Shell';
import './globals.css';
import SnowPacksContact from '@/components/SnowPacksContact'; // [snow-packs:contact]

const caslon = Libre_Caslon_Text({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-caslon' });
const hanken = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-hanken' });
const spline = Spline_Sans_Mono({ subsets: ['latin'], variable: '--font-spline' });

export const metadata: Metadata = {
  title: 'Private Markets Deal Room',
  description: 'Fund metrics, deal pipeline, document extraction and portfolio monitoring on Snowflake (synthetic data).',
};

// Sets the color scheme before first paint: the saved choice, otherwise the system preference.
const THEME = `try{var t=localStorage.getItem('pmdr-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${caslon.variable} ${hanken.variable} ${spline.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body><Shell>{children}</Shell><SnowPacksContact /></body>
    </html>
  );
}
