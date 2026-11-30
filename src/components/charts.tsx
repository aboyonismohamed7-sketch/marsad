import type { Signal, StrategyResult } from '@/lib/engine/strategies';

const COLOR: Record<Signal, string> = { buy: '#3FE0B0', sell: '#FF9A62', neutral: '#8B95A5' };

/** Candlestick chart with an EMA line. Always drawn left-to-right (time), even in RTL pages. */
export function CandleChart({
  candles,
  line = [],
  height = 220,
  label,
}: {
  candles: { o: number; h: number; l: number; c: number }[];
  line?: number[];
  height?: number;
  label: string;
}) {
  if (candles.length < 2) return <div style={{ height }} className="animate-pulse rounded-xl bg-white/5" />;
  const W = 600;
  const pad = 8;
  const lineVals = line.filter(Number.isFinite);
  const lo = Math.min(...candles.map((c) => c.l), ...lineVals);
  const hi = Math.max(...candles.map((c) => c.h), ...lineVals);
  const span = hi - lo || 1;
  const y = (v: number) => pad + (1 - (v - lo) / span) * (height - pad * 2);
  const step = W / candles.length;
  const bw = Math.max(2, step * 0.62);
  const path = line
    .map((v, i) => (Number.isFinite(v) ? `${i === 0 || !Number.isFinite(line[i - 1]) ? 'M' : 'L'}${(i * step + step / 2).toFixed(1)},${y(v).toFixed(1)}` : ''))
    .join('');
  return (
    <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} preserveAspectRatio="none" role="img" aria-label={label} className="block">
      <defs>
        <linearGradient id="emaGlow" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#6AA8FF" stopOpacity="0.9" />
          <stop offset="1" stopColor="#6AA8FF" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={W} y1={height * f} y2={height * f} stroke="rgba(255,255,255,.06)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
      ))}
      {candles.map((c, i) => {
        const up = c.c >= c.o;
        const x = i * step + step / 2;
        const top = y(Math.max(c.o, c.c));
        const bot = y(Math.min(c.o, c.c));
        const col = up ? COLOR.buy : COLOR.sell;
        return (
          <g key={i}>
            <line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} stroke={col} strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.8" />
            <rect x={x - bw / 2} y={top} width={bw} height={Math.max(1.2, bot - top)} rx="1" fill={col} opacity={up ? 0.95 : 0.85} />
          </g>
        );
      })}
      {path && <path d={path} fill="none" stroke="url(#emaGlow)" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Five segments, one per strategy, plus the agreement count. */
export function ConsensusMeter({ results, signal, agree, total, labels }: {
  results: StrategyResult[];
  signal: Signal;
  agree: number;
  total: number;
  labels: { title: string; signal: string; agree: string };
}) {
  return (
    <div className={`rounded-2xl p-4 ${signal === 'buy' ? 'bg-buy/10 glow-buy' : signal === 'sell' ? 'bg-sell/10 glow-sell' : 'glass'}`}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-sm text-muted">{labels.title}</div>
          <div className="mt-0.5 text-3xl font-bold" style={{ color: COLOR[signal] === '#8B95A5' ? '#E8ECF2' : COLOR[signal] }}>
            {labels.signal}
          </div>
        </div>
        <div className="text-end">
          <div className="num text-3xl font-bold" dir="ltr">
            {agree}<span className="text-lg text-muted">/{total}</span>
          </div>
          <div className="text-xs text-muted">{labels.agree}</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
        {results.map((r) => (
          <span key={r.id} className="h-2 rounded-full" style={{ background: COLOR[r.signal], opacity: r.signal === 'neutral' ? 0.35 : 1 }} />
        ))}
      </div>
    </div>
  );
}

/** Five small dots showing each strategy's vote. */
export function VoteDots({ results }: { results: StrategyResult[] }) {
  return (
    <span className="inline-flex gap-1" aria-hidden="true">
      {results.map((r) => (
        <span key={r.id} className="size-2 rounded-full" style={{ background: COLOR[r.signal], opacity: r.signal === 'neutral' ? 0.4 : 1 }} />
      ))}
    </span>
  );
}

export const STRATEGY_ICON: Record<string, string> = {
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  momentum: 'M3 12h4l3-8 4 16 3-8h4',
  meanReversion: 'M3 12c3-6 6-6 9 0s6 6 9 0',
  breakout: 'M4 18h16M4 6h16M12 16V8m0 0-3 3m3-3 3 3',
  supportResistance: 'M3 7h18M3 17h18M7 17l4-6 3 3 3-7',
};

export function StrategyIcon({ id, size = 22 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={STRATEGY_ICON[id]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
