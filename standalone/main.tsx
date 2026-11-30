// Single-file version of Marsad: no server, demo data computed in the browser.
// Pages are addressed by hash: #/ar, #/ar/dashboard, #/en, #/he/dashboard ...
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getDictionary } from '@/i18n';
import { isLocale, RTL, type Locale } from '@/i18n/config';
import Dashboard from '@/components/Dashboard';
import LandingView from '@/components/LandingView';
import SmoothScroll from '@/components/SmoothScroll';
import { PwaRegister } from '@/components/Pwa';

type Route = { lang: Locale; page: 'home' | 'dashboard'; anchor?: string };

// Routes are kept in memory; the hash only mirrors them as a plain name (#ar, #he-dashboard),
// because some hosts (like Claude's viewer) allow nothing else in the hash.
function initialRoute(): Route {
  const m = location.hash.match(/^#(en|ar|he)(-dashboard)?$/);
  if (m) return { lang: m[1] as Locale, page: m[2] ? 'dashboard' : 'home' };
  let saved: string | null = null;
  try { saved = localStorage.getItem('locale'); } catch {}
  // Opened as an installed app (home-screen icon or Android APK): start on the dashboard.
  const asApp = new URLSearchParams(location.search).has('app') || 'Capacitor' in window || matchMedia('(display-mode: standalone)').matches;
  return { lang: saved && isLocale(saved) ? saved : 'ar', page: asApp ? 'dashboard' : 'home' };
}

function parseHref(href: string, current: Route): Route {
  const [path, anchor] = href.split('#');
  const parts = path.split('/').filter(Boolean);
  const lang = parts[0] && isLocale(parts[0]) ? parts[0] : current.lang;
  return { lang, page: parts[1] === 'dashboard' ? 'dashboard' : 'home', anchor };
}

function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  (window as unknown as { __marsadPath: string }).__marsadPath = `/${route.lang}${route.page === 'dashboard' ? '/dashboard' : ''}`;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a');
      const href = a?.getAttribute('href');
      if (!href) return;
      if (href.startsWith('/')) {
        e.preventDefault();
        setRoute((cur) => {
          const next = parseHref(href, cur);
          try { localStorage.setItem('locale', next.lang); } catch {}
          return next;
        });
      } else if (href.startsWith('#')) {
        e.preventDefault();
        document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    const t = getDictionary(route.lang);
    document.documentElement.lang = route.lang;
    document.documentElement.dir = RTL[route.lang] ? 'rtl' : 'ltr';
    document.title = t.meta.title;
    try { history.replaceState(null, '', `#${route.lang}${route.page === 'dashboard' ? '-dashboard' : ''}`); } catch {}
    if (route.anchor) setTimeout(() => document.getElementById(route.anchor!)?.scrollIntoView({ behavior: 'smooth' }), 300);
    else scrollTo(0, 0);
  }, [route]);

  const t = getDictionary(route.lang);
  return route.page === 'dashboard' ? (
    <Dashboard key={route.lang} lang={route.lang} t={t} />
  ) : (
    <LandingView key={route.lang} lang={route.lang} t={t} />
  );
}

createRoot(document.getElementById('root')!).render(
  <>
    <SmoothScroll />
    <PwaRegister />
    <App />
  </>,
);
