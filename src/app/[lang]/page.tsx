import { notFound } from 'next/navigation';
import { getDictionary } from '@/i18n';
import { isLocale } from '@/i18n/config';
import LandingView from '@/components/LandingView';

export default async function Home({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <LandingView lang={lang} t={getDictionary(lang)} />;
}
