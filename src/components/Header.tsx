import type { Dict } from '@/i18n';
import type { Locale } from '@/i18n/config';
import LanguageSwitcher from './LanguageSwitcher';
import { InstallButton } from './Pwa';
import { Logo } from './ui';

export default function Header({ lang, t }: { lang: Locale; t: Dict }) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 sm:px-6">
        <a href={`/${lang}`} className="flex items-center gap-2.5 text-xl font-bold tracking-wider text-text">
          <Logo /> MARSAD
        </a>
        <nav className="hidden sm:flex flex-auto flex-wrap gap-x-6 gap-y-2 text-[15px]">
          <a href="#markets" className="text-soft hover:text-text">{t.nav.markets}</a>
          <a href="#strategies" className="text-soft hover:text-text">{t.nav.strategies}</a>
          <a href="#pricing" className="text-soft hover:text-text">{t.nav.pricing}</a>
          <a href={`/${lang}/dashboard`} className="text-soft hover:text-text">{t.nav.dashboard}</a>
        </nav>
        <div className="flex-auto sm:hidden" />
        <LanguageSwitcher current={lang} label={t.nav.language} />
        <InstallButton t={t} />
        <a href="#pricing" className="hidden min-h-11 items-center rounded-xl bg-gradient-to-b from-[#5af5c8] to-[#2cc79a] px-5 text-[15px] font-bold text-buy-ink sm:inline-flex">
          {t.cta.trial}
        </a>
      </div>
    </header>
  );
}
