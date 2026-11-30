import type { Dict } from '@/i18n';
import type { Locale } from '@/i18n/config';

const ICONS = {
  analysis: 'M4 19V9m6 10V5m6 14v-7m4 7H2',
  strategies: 'M4 6h16M4 12h10M4 18h6',
  plans: 'M4 7h16v10H4zM4 11h16',
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
};

/** Phone-only bottom tab bar, so the installed app feels like an app. */
export default function TabBar({ lang, t, active }: { lang: Locale; t: Dict; active: 'analysis' | 'home' }) {
  const tabs = [
    { id: 'analysis' as const, href: `/${lang}/dashboard`, label: t.tabs.analysis },
    { id: 'strategies' as const, href: `/${lang}#strategies`, label: t.tabs.strategies },
    { id: 'plans' as const, href: `/${lang}#pricing`, label: t.tabs.plans },
    { id: 'home' as const, href: `/${lang}`, label: t.tabs.home },
  ];
  return (
    <>
      <div className="h-[calc(64px+env(safe-area-inset-bottom))] sm:hidden" aria-hidden="true" />
      <nav aria-label={t.tabs.label} className="fixed inset-x-0 bottom-0 z-40 border-t border-white/8 bg-ink/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden">
        <ul className="grid grid-cols-4">
          {tabs.map((tab) => {
            const on = tab.id === active;
            return (
              <li key={tab.id}>
                <a href={tab.href} aria-current={on ? 'page' : undefined} className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${on ? 'text-buy' : 'text-muted'}`}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d={ICONS[tab.id]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {tab.label}
                  {on && <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 rounded-full bg-buy shadow-[0_0_12px_2px_rgba(63,224,176,.6)]" />}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
