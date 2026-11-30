import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { isLocale, LOCALES, RTL } from '@/i18n/config';
import { getDictionary } from '@/i18n';
import SmoothScroll from '@/components/SmoothScroll';
import { PwaRegister } from '@/components/Pwa';
import '../globals.css';

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getDictionary(lang);
  return {
    title: t.meta.title,
    description: t.meta.description,
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
    applicationName: 'Marsad',
    appleWebApp: { capable: true, title: 'Marsad', statusBarStyle: 'black' },
    icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
  };
}

export const viewport: Viewport = {
  themeColor: '#0A0E14',
  colorScheme: 'dark',
  viewportFit: 'cover',
};

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html lang={lang} dir={RTL[lang] ? 'rtl' : 'ltr'}>
      <head>
        {/* Adds .js before paint so reveal animations never flash. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-ink text-text">
        <SmoothScroll />
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
