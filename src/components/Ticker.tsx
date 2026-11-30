'use client';

import { useEffect, useState } from 'react';
import type { Dict } from '@/i18n';
import type { InstrumentAnalysis } from '@/lib/market/analyze';
import { fetchAnalysis } from '@/lib/market/client';
import { formatPrice } from './ui';

/** Scrolling strip of every instrument: price, change and consensus arrow. */
export default function Ticker({ t }: { t: Dict }) {
  const [items, setItems] = useState<InstrumentAnalysis[]>([]);
  useEffect(() => {
    let live = true;
    fetchAnalysis('4h')
      .then((r) => live && setItems(r.instruments.filter((i) => !i.error)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!items.length) return <div className="h-12 border-y border-white/5" />;
  const row = [...items, ...items];
  return (
    <div className="relative overflow-hidden border-y border-white/5 bg-white/[0.02] [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]" dir="ltr" aria-label={t.nav.markets}>
      <ul className="marquee flex">
        {row.map((i, n) => (
          <li key={n} aria-hidden={n >= items.length} className="flex h-12 items-center gap-3 px-6 text-sm">
            <span className="font-semibold">{i.symbol}</span>
            <span className="num text-soft">{formatPrice(i.last)}</span>
            <span className={`num ${i.changePct >= 0 ? 'text-buy' : 'text-sell'}`}>
              {i.changePct >= 0 ? '▲' : '▼'} {Math.abs(i.changePct).toFixed(2)}%
            </span>
            <span className="text-white/15">|</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
