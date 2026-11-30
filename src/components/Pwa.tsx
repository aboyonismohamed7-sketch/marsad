'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { Dict } from '@/i18n';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// ---- shared install state (the browser fires beforeinstallprompt once, early) ----
let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

type Mode = 'hidden' | 'prompt' | 'ios';
function getMode(): Mode {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return 'hidden';
  if (deferred) return 'prompt';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1);
  return ios ? 'ios' : 'hidden';
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Registers the service worker (production only, so dev hot-reload isn't cached). */
export function PwaRegister() {
  useEffect(() => {
    // NEXT_PUBLIC_PWA=1: the single-file build hosted in a sub-folder (e.g. GitHub Pages), with sw.js beside it.
    const pwaFile = process.env.NEXT_PUBLIC_PWA === '1';
    if (process.env.NODE_ENV !== 'production' || (process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1' && !pwaFile) || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register(pwaFile ? './sw.js' : '/sw.js', { scope: pwaFile ? './' : '/', updateViaCache: 'none' }).catch(() => {});
  }, []);
  return null;
}

/** "Install app" button: native prompt on Android/Chrome, step-by-step sheet on iPhone/iPad. */
export function InstallButton({ t, className = '' }: { t: Dict; className?: string }) {
  const mode = useSyncExternalStore<Mode>(subscribe, getMode, () => 'hidden');
  const [open, setOpen] = useState(false);
  if (mode === 'hidden') return null;

  const onClick = async () => {
    if (mode === 'ios') return setOpen(true);
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    emit();
  };

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-buy/60 px-4 text-[15px] font-semibold text-buy hover:bg-buy/10 ${className}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t.install.button}
      </button>
      {open &&
        createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="ios-install-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <h2 id="ios-install-title" className="mb-4 text-xl font-bold">{t.install.iosTitle}</h2>
            <ol className="mb-6 flex flex-col gap-3">
              {t.install.iosSteps.map((s, i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="flex size-8 flex-none items-center justify-center rounded-lg border border-line-2 font-bold text-buy">{i + 1}</span>
                  <span>{s}</span>
                  {i === 0 && (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="ms-auto flex-none text-[#4C9BFF]">
                      <path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => setOpen(false)} className="min-h-12 w-full rounded-xl bg-buy font-semibold text-buy-ink">
              {t.install.close}
            </button>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
