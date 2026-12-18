import type { Metadata } from 'next';
import './globals.css';
import Shell from '@/components/Shell';

export const metadata: Metadata = {
  title: 'Identity Governance Hygiene (Snowflake example)',
  description: 'Turn access and authentication signals into accountable review work. Synthetic data.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
