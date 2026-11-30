import type { Signal } from '@/lib/engine/strategies';

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="8" stroke="#3FE0B0" strokeWidth="2" />
      <path d="M8 18V12M14 20V8M20 16V11" stroke="#3FE0B0" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

const CHIP: Record<Signal, string> = {
  buy: 'bg-buy/15 text-buy ring-1 ring-buy/25',
  sell: 'bg-sell/15 text-sell ring-1 ring-sell/25',
  neutral: 'bg-white/6 text-soft ring-1 ring-white/8',
};

export function SignalChip({ signal, label, size = 'md' }: { signal: Signal; label: string; size?: 'sm' | 'md' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold ${CHIP[signal]} ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-[13px]'
      }`}
    >
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        {signal === 'buy' && <path d="M5 1.5 9 8H1z" fill="currentColor" />}
        {signal === 'sell' && <path d="M5 8.5 1 2h8z" fill="currentColor" />}
        {signal === 'neutral' && <rect x="1.5" y="4" width="7" height="2" rx="1" fill="currentColor" />}
      </svg>
      {label}
    </span>
  );
}

export function Sparkline({ values, signal, height = 80 }: { values: number[]; signal: Signal; height?: number }) {
  if (values.length < 2) return <div style={{ height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 300;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(6 + (1 - (v - min) / span) * (height - 12)).toFixed(1)}`).join(' ');
  const color = signal === 'buy' ? '#3FE0B0' : signal === 'sell' ? '#FF9A62' : '#B8C0CC';
  const id = `sp${Math.round(values[0] * 1000) % 100000}${values.length}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden="true" className="block">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${pts} ${w},${height}`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function formatPrice(n: number): string {
  if (!Number.isFinite(n)) return '–';
  const digits = n >= 1000 ? 2 : n >= 10 ? 2 : 4;
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
