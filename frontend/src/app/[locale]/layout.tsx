import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { SessionProvider } from '@/lib/session';
import HtmlLang from '@/components/HtmlLang';

export default async function LocaleLayout({
  children,
  params: { locale }
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  const messages = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <HtmlLang locale={locale} />
      <SessionProvider>
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </SessionProvider>
    </NextIntlClientProvider>
  );
}
