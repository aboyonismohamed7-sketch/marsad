'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import type { Dict } from '@/i18n';
import { fmt, type Locale } from '@/i18n/config';
import { STRATEGY_IDS } from '@/lib/engine/strategies';
import type { AnalysisResponse, InstrumentAnalysis } from '@/lib/market/analyze';
import { fetchAnalysis } from '@/lib/market/client';
import { TIMEFRAMES, type Market, type Timeframe } from '@/lib/market/instruments';
import { CandleChart, ConsensusMeter, StrategyIcon, VoteDots } from './charts';
import LanguageSwitcher from './LanguageSwitcher';
import { InstallButton } from './Pwa';
import Segmented from './Segmented';
import TabBar from './TabBar';
import { formatPrice, Logo, SignalChip, Sparkline } from './ui';

const TF_LABEL: Record<Timeframe, string> = { '1h': '1H', '4h': '4H', '1day': '1D' };
const REFRESH_MS = 60_000;
const MARKET_TAG: Record<Market, string> = { stocks: 'STK', fx: 'FX', cmd: 'CMD' };

function Change({ v }: { v: number }) {
  return (
    <span className={`num ${v >= 0 ? 'text-buy' : 'text-sell'}`} dir="ltr">
      {v >= 0 ? '+' : ''}{v.toFixed(2)}%
    </span>
  );
}

export default function Dashboard({ lang, t }: { lang: Locale; t: Dict }) {
  const [tf, setTf] = useState<Timeframe>('4h');
  const [market, setMarket] = useState<Market | 'all'>('all');
  const [selected, setSelected] = useState('XAU/USD');
  const [data, setData] = useState<AnalysisResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const detailRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let live = true;
    const run = () =>
      fetchAnalysis(tf)
        .then((d) => {
          if (!live) return;
          setData(d);
          setFailed(false);
        })
        .catch(() => live && setFailed(true));
    run();
    const id = setInterval(run, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [tf, reloadKey]);

  useEffect(() => {
    if (!detailRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(detailRef.current.querySelectorAll('[data-anim]'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.05, ease: 'power3.out' });
  }, [selected, data?.generatedAt]);

  const all = useMemo(() => data?.instruments ?? [], [data]);
  const rows = useMemo(() => all.filter((i) => market === 'all' || i.market === market), [all, market]);
  const sel = all.find((i) => i.symbol === selected) ?? all[0];
  const counts = { buy: 0, sell: 0, neutral: 0 };
  all.forEach((i) => !i.error && counts[i.consensus.signal]++);
  const marketCount = (m: Market | 'all') => all.filter((i) => m === 'all' || i.market === m).length;

  const pick = (sym: string) => {
    setSelected(sym);
    if (window.innerWidth < 1024) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <div className="relative flex min-h-screen flex-wrap">
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_80%_at_70%_-10%,rgba(63,224,176,.16),transparent),radial-gradient(50%_70%_at_10%_-20%,rgba(42,91,255,.18),transparent)]" />

      <aside className="flex w-full flex-row items-center justify-between gap-2 border-b border-white/5 bg-ink/60 px-4 py-3 backdrop-blur-xl sm:sticky sm:top-0 sm:h-screen sm:w-auto sm:min-w-[210px] sm:max-w-[250px] sm:flex-[1_1_220px] sm:flex-col sm:items-stretch sm:justify-start sm:border-e sm:border-b-0 sm:py-6">
        <a href={`/${lang}`} className="flex items-center gap-2.5 px-2 text-lg font-bold tracking-wider text-text sm:pb-6">
          <Logo size={26} /> MARSAD
        </a>
        <InstallButton t={t} className="sm:hidden" />
        <nav className="hidden flex-col gap-1 sm:flex">
          {t.dashboard.nav.map((label, i) => (
            <a
              key={label}
              href={i === 3 ? `/${lang}#pricing` : i === 0 ? `/${lang}/dashboard` : '#'}
              aria-current={i === 0 ? 'page' : undefined}
              className={`flex min-h-11 items-center rounded-xl px-3 font-medium transition-colors ${i === 0 ? 'bg-white/8 text-text' : 'text-muted hover:bg-white/5 hover:text-text'}`}
            >
              {label}
            </a>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 flex-[999_1_560px] px-4 pt-5 pb-10 sm:px-7 sm:pt-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t.dashboard.title}</h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-muted" aria-live="polite">
              <span className={`size-2 rounded-full ${data ? 'bg-buy' : 'bg-muted'} ${data ? 'animate-pulse' : ''}`} />
              {data
                ? `${data.demo ? '' : t.dashboard.live + ' · '}${t.dashboard.updated} ${new Date(data.generatedAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}`
                : t.dashboard.loading}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Segmented label={t.dashboard.timeframe} options={TIMEFRAMES.map((x) => ({ id: x, label: TF_LABEL[x] }))} value={tf} ltr size="sm"
              onChange={(x) => {
                if (x !== tf) setData(null);
                setTf(x);
              }}
            />
            <LanguageSwitcher current={lang} label={t.nav.language} />
          </div>
        </div>

        {data?.demo && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sell/25 bg-sell/[0.07] px-4 py-3 text-sm text-soft" role="note">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 flex-none text-sell"><path d="M12 8v5m0 3.5v.5M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            {t.dashboard.demo}
          </div>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
          {(['buy', 'sell', 'neutral'] as const).map((k) => (
            <div key={k} className={`glass rounded-2xl p-3 sm:p-4 ${k === 'buy' ? 'border-buy/20' : ''}`}>
              <div className={`num text-2xl font-extrabold sm:text-3xl ${k === 'buy' ? 'text-buy' : k === 'sell' ? 'text-sell' : 'text-text'}`}>{data ? counts[k] : '–'}</div>
              <div className="mt-0.5 text-xs text-muted sm:text-sm">{k === 'buy' ? t.ui.buys : k === 'sell' ? t.ui.sells : t.ui.neutrals}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 mb-4">
          <Segmented
            label={t.nav.markets}
            value={market}
            onChange={setMarket}
            options={(['all', 'stocks', 'fx', 'cmd'] as const).map((m) => ({ id: m, label: m === 'all' ? t.markets.all : t.markets[m].name, count: data ? marketCount(m) : undefined }))}
          />
        </div>

        {failed && !data && (
          <div className="glass mb-5 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm">
            {t.dashboard.failed}
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="min-h-9 rounded-lg border border-white/15 px-3 font-semibold">{t.dashboard.retry}</button>
          </div>
        )}

        <div className="flex flex-wrap items-start gap-5">
          <div className="min-w-0 flex-[999_1_560px]">
            {/* Phone & tablet: cards */}
            <ul className="grid gap-2.5 lg:hidden">
              {!data && Array.from({ length: 5 }, (_, i) => <li key={i} className="glass h-[92px] animate-pulse rounded-2xl" />)}
              {rows.map((r) => (
                <li key={r.symbol}>
                  <InstrumentCard r={r} t={t} active={r.symbol === sel?.symbol} onPick={() => pick(r.symbol)} />
                </li>
              ))}
            </ul>

            {/* Desktop: table */}
            <div className="glass hidden overflow-x-auto rounded-3xl lg:block" data-lenis-prevent>
              <table className="w-full min-w-[740px] border-collapse text-sm">
                <thead>
                  <tr className="text-xs text-muted">
                    <th scope="col" className="ps-6 pe-2 py-4 text-start font-medium">{t.dashboard.instrument}</th>
                    <th scope="col" className="px-2 py-4 text-start font-medium">{t.dashboard.price}</th>
                    <th scope="col" className="hidden w-[110px] px-2 py-4 2xl:table-cell" aria-hidden="true" />
                    {STRATEGY_IDS.map((id) => (
                      <th key={id} scope="col" className="px-2 py-4 text-start font-medium">{t.dashboard.short[id]}</th>
                    ))}
                    <th scope="col" className="px-3 py-4 text-start font-medium">{t.dashboard.consensus}</th>
                  </tr>
                </thead>
                <tbody>
                  {!data && Array.from({ length: 7 }, (_, i) => (
                    <tr key={i} className="border-t border-white/5"><td colSpan={8} className="px-5 py-5"><div className="h-4 animate-pulse rounded bg-white/5" /></td></tr>
                  ))}
                  {rows.map((r) => {
                    const on = r.symbol === sel?.symbol;
                    return (
                      <tr key={r.symbol} className={`border-t border-white/5 transition-colors ${on ? 'bg-buy/[0.06]' : 'hover:bg-white/[0.03]'}`}>
                        <th scope="row" className="p-0 text-start">
                          <button type="button" onClick={() => pick(r.symbol)} aria-pressed={on} className="flex min-h-[60px] w-full items-center gap-3 ps-3 pe-2 text-start">
                            <span className={`h-8 w-1 rounded-full ${on ? 'bg-buy' : 'bg-transparent'}`} />
                            <span>
                              <span className="block text-[15px] font-bold" dir="ltr">{r.symbol}</span>
                              <span className="block text-xs font-normal text-muted">{t.markets[r.market].name}</span>
                            </span>
                          </button>
                        </th>
                        <td className="px-2 py-2" dir="ltr">
                          <div className="num font-semibold">{formatPrice(r.last)}</div>
                          {Number.isFinite(r.last) && <div className="text-xs"><Change v={r.changePct} /></div>}
                        </td>
                        <td className="hidden px-2 py-2 2xl:table-cell"><Sparkline values={r.spark.slice(-30)} signal={r.consensus.signal} height={34} /></td>
                        {r.error ? (
                          <td colSpan={6} className="px-2 py-2 text-muted">{t.dashboard.error}</td>
                        ) : (
                          <>
                            {r.results.map((s) => (
                              <td key={s.id} className="px-2 py-2"><SignalChip signal={s.signal} label={t.signal[s.signal]} size="sm" /></td>
                            ))}
                            <td className="px-3 py-2">
                              <span className="flex items-center gap-2">
                                <SignalChip signal={r.consensus.signal} label={t.signal[r.consensus.signal]} size="sm" />
                                <span className="num text-muted" dir="ltr">{r.consensus.agree}/{r.consensus.total}</span>
                              </span>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <section ref={detailRef} aria-label={sel?.symbol ?? ''} className="glass min-w-0 flex-[1_1_320px] scroll-mt-4 rounded-3xl p-5 lg:sticky lg:top-6">
            {sel ? (
              <>
                <div data-anim className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-extrabold" dir="ltr">{sel.symbol}</h2>
                    <div className="text-sm text-muted">{t.markets[sel.market].name} · <span dir="ltr">{TF_LABEL[tf]}</span></div>
                  </div>
                  <div className="text-end" dir="ltr">
                    <div className="num text-2xl font-bold">{formatPrice(sel.last)}</div>
                    <div className="text-sm"><Change v={sel.changePct} /></div>
                  </div>
                </div>
                <div data-anim className="my-4 rounded-2xl bg-black/20 p-2">
                  <CandleChart candles={sel.chart} line={sel.ema50} height={190} label={t.ui.chart} />
                  <div className="flex items-center gap-2 px-1 pt-1 text-[11px] text-muted">
                    <span className="h-0.5 w-4 rounded bg-blue" /> EMA 50
                  </div>
                </div>
                <div data-anim>
                  <ConsensusMeter results={sel.results} signal={sel.consensus.signal} agree={sel.consensus.agree} total={sel.consensus.total}
                    labels={{ title: t.dashboard.consensus, signal: t.signal[sel.consensus.signal], agree: t.ui.agree }} />
                </div>
                <h3 data-anim className="mt-5 mb-2 text-sm font-semibold text-muted">{t.dashboard.whyTitle}</h3>
                <ul className="grid gap-2">
                  {sel.results.map((s) => (
                    <li data-anim key={s.id} className="rounded-2xl bg-white/[0.035] p-3">
                      <div className="flex items-center justify-between gap-2.5">
                        <span className="flex items-center gap-2.5 font-semibold">
                          <span className="flex size-8 items-center justify-center rounded-lg bg-white/5 text-soft"><StrategyIcon id={s.id} size={18} /></span>
                          {t.strategies[s.id].name}
                        </span>
                        <SignalChip signal={s.signal} label={t.signal[s.signal]} size="sm" />
                      </div>
                      <p className="mt-2 text-[13px] leading-relaxed text-muted">{fmt((t.rules as Record<string, string>)[s.rule] ?? s.rule, s.values)}</p>
                    </li>
                  ))}
                </ul>
                <button type="button" className="mt-4 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#5af5c8] to-[#2cc79a] font-bold text-buy-ink">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8m4 12a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {t.dashboard.alert}
                </button>
              </>
            ) : (
              <div className="h-[520px] animate-pulse rounded-2xl bg-white/5" />
            )}
          </section>
        </div>

        <p className="mt-8 max-w-[820px] text-[13px] text-muted">{t.disclaimer}</p>
        <TabBar lang={lang} t={t} active="analysis" />
      </main>
    </div>
  );
}

function InstrumentCard({ r, t, active, onPick }: { r: InstrumentAnalysis; t: Dict; active: boolean; onPick: () => void }) {
  const sig = r.consensus.signal;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`glass flex w-full items-center gap-3 rounded-2xl p-3.5 text-start transition-transform active:scale-[.985] ${active ? (sig === 'sell' ? 'glow-sell' : 'glow-buy') : ''}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[17px] font-bold" dir="ltr">{r.symbol}</span>
          <span className="rounded-md bg-white/6 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-muted">{MARKET_TAG[r.market]}</span>
        </div>
        <div className="mt-1 flex items-center gap-2 text-sm" dir="ltr">
          <span className="num font-medium text-soft">{formatPrice(r.last)}</span>
          {Number.isFinite(r.last) && <Change v={r.changePct} />}
        </div>
        {!r.error && <div className="mt-2"><VoteDots results={r.results} /></div>}
      </div>
      <div className="w-[84px] flex-none"><Sparkline values={r.spark.slice(-30)} signal={sig} height={40} /></div>
      <div className="flex w-[78px] flex-none flex-col items-end gap-1">
        {r.error ? <span className="text-xs text-muted">{t.dashboard.error}</span> : (
          <>
            <SignalChip signal={sig} label={t.signal[sig]} size="sm" />
            <span className="num text-xs text-muted" dir="ltr">{r.consensus.agree}/{r.consensus.total}</span>
          </>
        )}
      </div>
    </button>
  );
}
