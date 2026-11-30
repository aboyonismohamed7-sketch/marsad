'use client';

import { useEffect, useState } from 'react';
import type { Dict } from '@/i18n';
import type { AnalysisResponse, InstrumentAnalysis } from '@/lib/market/analyze';
import { fetchAnalysis } from '@/lib/market/client';
import { CandleChart, StrategyIcon } from './charts';
import { formatPrice, SignalChip } from './ui';

/** Live card in the hero: the engine's current read on one instrument (4h). */
export default function HeroPreview({ t, symbol = 'XAU/USD' }: { t: Dict; symbol?: string }) {
  const [data, setData] = useState<{ res: AnalysisResponse; inst: InstrumentAnalysis } | null>(null);

  useEffect(() => {
    let live = true;
    fetchAnalysis('4h')
      .then((res) => {
        const inst = res.instruments.find((i) => i.symbol === symbol);
        if (live && inst) setData({ res, inst });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [symbol]);

  const inst = data?.inst;
  const sig = inst?.consensus.signal ?? 'neutral';
  return (
    <div className="relative">
      <div aria-hidden="true" className="absolute -inset-6 -z-10 rounded-[40px] bg-[radial-gradient(closest-side,rgba(63,224,176,.25),transparent)] blur-2xl" />
      <div className="glass rounded-3xl p-5 sm:p-6" aria-busy={!inst}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-buy opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex size-2.5 rounded-full bg-buy" />
              </span>
              <span className="text-xs text-muted">{data ? (data.res.demo ? t.dashboard.demo.split(':')[0] : t.hero.liveFrom) : t.dashboard.loading}</span>
            </div>
            <div className="mt-1 text-2xl font-bold" dir="ltr">{symbol}</div>
          </div>
          <div className="text-end" dir="ltr">
            <div className="num text-2xl font-semibold">{inst ? formatPrice(inst.last) : '—'}</div>
            {inst && (
              <div className={`num text-sm ${inst.changePct >= 0 ? 'text-buy' : 'text-sell'}`}>
                {inst.changePct >= 0 ? '+' : ''}{inst.changePct.toFixed(2)}%
              </div>
            )}
          </div>
        </div>
        <div className="my-4">
          <CandleChart candles={inst?.chart.slice(-40) ?? []} line={inst?.ema50.slice(-40)} height={150} label={t.ui.chart} />
        </div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-sm text-muted">{t.dashboard.consensus}</span>
          {inst && (
            <span className="flex items-center gap-2">
              <SignalChip signal={sig} label={t.signal[sig]} />
              <span className="num text-sm text-muted" dir="ltr">{inst.consensus.agree}/{inst.consensus.total}</span>
            </span>
          )}
        </div>
        <ul className="grid gap-1.5">
          {(inst?.results ?? Array.from({ length: 5 }, () => null)).map((r, i) => (
            <li key={i} className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-white/[0.035] px-3 py-2">
              {r ? (
                <>
                  <span className="flex items-center gap-2.5 text-[15px]">
                    <span className="text-muted"><StrategyIcon id={r.id} size={18} /></span>
                    {t.strategies[r.id].name}
                  </span>
                  <SignalChip signal={r.signal} label={t.signal[r.signal]} size="sm" />
                </>
              ) : (
                <span className="inline-block h-3 w-28 animate-pulse rounded bg-white/10" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
