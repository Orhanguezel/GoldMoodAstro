import type { ReactNode } from 'react';
import type { Metadata } from 'next';

import { buildPageMetadata } from '@/seo/server';

const TITLES: Record<string, string> = { tr: 'Şifremi Unuttum', en: 'Forgot Password', de: 'Passwort vergessen' };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const base = await buildPageMetadata({
    locale,
    pageKey: 'forgot-password',
    pathname: '/forgot-password',
    fallback: { title: TITLES[locale] ?? TITLES.tr },
  });
  return { ...base, robots: { index: false, follow: false } };
}

export default function ForgotPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
