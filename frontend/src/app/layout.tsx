import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'HOLDYNGS AgrootechHSS',
  description: 'Satellite soil analysis & crop recommendations'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // French by default; components/HtmlLang corrects it for /en pages. (Reading the locale
  // here would make every route dynamic, including the static not-found page.)
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className="min-h-screen flex flex-col antialiased">
        {children}
      </body>
    </html>
  );
}
