'use client';
import { useEffect } from 'react';

/** Keeps <html lang> in step with the route's locale (screen readers, hyphenation). */
export default function HtmlLang({ locale }: { locale: string }) {
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return null;
}
