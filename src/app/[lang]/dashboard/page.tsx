import { notFound } from 'next/navigation';
import { getDictionary } from '@/i18n';
import { isLocale } from '@/i18n/config';
import Dashboard from '@/components/Dashboard';

export default async function DashboardPage({ params }: PageProps<'/[lang]/dashboard'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <Dashboard lang={lang} t={getDictionary(lang)} />;
}
