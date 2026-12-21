import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'HOLDYNGS AgrootechHSS',
  description: 'Satellite soil analysis & crop recommendations'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html suppressHydrationWarning>
      <body className="min-h-screen flex flex-col antialiased">
        {children}
      </body>
    </html>
  );
}
