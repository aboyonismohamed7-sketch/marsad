'use client';

import { usePathname } from 'next/navigation';
import { LOCALE_LABEL, LOCALES, type Locale } from '@/i18n/config';

export default function LanguageSwitcher({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname() ?? `/${current}`;
  const rest = pathname.replace(/^\/(en|ar|he)(?=\/|$)/, '');
  return (
    <div role="group" aria-label={label} className="glass flex gap-1 rounded-xl p-1">
      {LOCALES.map((l) => (
        <a
          key={l}
          href={`/${l}${rest}`}
          hrefLang={l}
          lang={l}
          aria-current={l === current ? 'true' : undefined}
          onClick={() => (document.cookie = `locale=${l}; path=/; max-age=31536000; samesite=lax`)}
          className={`inline-flex min-h-9 min-w-[52px] items-center justify-center rounded-[7px] px-3 text-sm font-semibold transition-colors ${
            l === current ? 'bg-white text-ink' : 'text-muted hover:text-text'
          }`}
        >
          {LOCALE_LABEL[l]}
        </a>
      ))}
    </div>
  );
}
