import { bollinger, ema, macd, percentile, rsi, type Candle } from './indicators';

export type Signal = 'buy' | 'sell' | 'neutral';

export type StrategyId = 'trend' | 'momentum' | 'meanReversion' | 'breakout' | 'supportResistance';

/** `rule` is a translation key under `rules.` in the dictionaries; `values` fill its placeholders. */
export type StrategyResult = {
  id: StrategyId;
  signal: Signal;
  rule: string;
  values: Record<string, number>;
};

export const STRATEGY_IDS: StrategyId[] = ['trend', 'momentum', 'meanReversion', 'breakout', 'supportResistance'];

const r = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const last = <T,>(xs: T[], back = 0) => xs[xs.length - 1 - back];

/** 1. Trend following: EMA 50 vs EMA 200, with price confirming. */
export function trend(candles: Candle[]): StrategyResult {
  const c = candles.map((x) => x.c);
  if (c.length < 200) return { id: 'trend', signal: 'neutral', rule: 'insufficientData', values: { need: 200 } };
  const f = last(ema(c, 50));
  const s = last(ema(c, 200));
  const close = last(c);
  const values = { fast: r(f, 4), slow: r(s, 4) };
  if (f > s && close > f) return { id: 'trend', signal: 'buy', rule: 'trendUp', values };
  if (f < s && close < f) return { id: 'trend', signal: 'sell', rule: 'trendDown', values };
  return { id: 'trend', signal: 'neutral', rule: 'trendMixed', values };
}

/** 2. Momentum: MACD 12/26/9 above/below its signal line with a growing histogram. */
export function momentum(candles: Candle[]): StrategyResult {
  const c = candles.map((x) => x.c);
  const m = macd(c);
  const h = last(m.hist);
  const hPrev = last(m.hist, 1);
  if (!Number.isFinite(h) || !Number.isFinite(hPrev))
    return { id: 'momentum', signal: 'neutral', rule: 'insufficientData', values: { need: 35 } };
  const values = { macd: r(last(m.line), 5), signal: r(last(m.signal), 5) };
  if (h > 0 && h > hPrev) return { id: 'momentum', signal: 'buy', rule: 'macdUp', values };
  if (h < 0 && h < hPrev) return { id: 'momentum', signal: 'sell', rule: 'macdDown', values };
  return { id: 'momentum', signal: 'neutral', rule: 'macdFading', values };
}

/** 3. Mean reversion: RSI 14 below 30 (oversold) or above 70 (overbought). */
export function meanReversion(candles: Candle[]): StrategyResult {
  const v = last(rsi(candles.map((x) => x.c), 14));
  if (!Number.isFinite(v)) return { id: 'meanReversion', signal: 'neutral', rule: 'insufficientData', values: { need: 15 } };
  const values = { rsi: r(v, 1) };
  if (v < 30) return { id: 'meanReversion', signal: 'buy', rule: 'rsiOversold', values };
  if (v > 70) return { id: 'meanReversion', signal: 'sell', rule: 'rsiOverbought', values };
  return { id: 'meanReversion', signal: 'neutral', rule: 'rsiNeutral', values };
}

/** 4. Volatility breakout: close outside Bollinger 20/2 after a squeeze. */
export function breakout(candles: Candle[]): StrategyResult {
  const c = candles.map((x) => x.c);
  if (c.length < 60) return { id: 'breakout', signal: 'neutral', rule: 'insufficientData', values: { need: 60 } };
  const b = bollinger(c, 20, 2);
  const w = b.width;
  // Squeeze: the narrowest band width of the 10 bars before this one is in
  // the lowest 20% of the last 100 bars.
  const hist = w.slice(Math.max(0, w.length - 101), w.length - 1);
  const recentMin = Math.min(...w.slice(w.length - 11, w.length - 1).filter(Number.isFinite));
  const squeeze = recentMin <= percentile(hist, 0.2);
  const close = last(c);
  const values = { upper: r(last(b.upper), 4), lower: r(last(b.lower), 4) };
  if (squeeze && close > last(b.upper)) return { id: 'breakout', signal: 'buy', rule: 'bbBreakUp', values };
  if (squeeze && close < last(b.lower)) return { id: 'breakout', signal: 'sell', rule: 'bbBreakDown', values };
  return { id: 'breakout', signal: 'neutral', rule: squeeze ? 'bbSqueeze' : 'bbInside', values };
}

/** 5. Support & resistance: the 20-bar range before the current bar. */
export function supportResistance(candles: Candle[], lookback = 20, zone = 0.15): StrategyResult {
  if (candles.length < lookback + 1)
    return { id: 'supportResistance', signal: 'neutral', rule: 'insufficientData', values: { need: lookback + 1 } };
  const win = candles.slice(-lookback - 1, -1);
  const support = Math.min(...win.map((x) => x.l));
  const resistance = Math.max(...win.map((x) => x.h));
  const cur = last(candles);
  const range = resistance - support;
  const values = { support: r(support, 4), resistance: r(resistance, 4) };
  if (cur.c > resistance) return { id: 'supportResistance', signal: 'buy', rule: 'srBreakUp', values };
  if (cur.c < support) return { id: 'supportResistance', signal: 'sell', rule: 'srBreakDown', values };
  const pos = range > 0 ? (cur.c - support) / range : 0.5;
  if (pos <= zone && cur.c > cur.o) return { id: 'supportResistance', signal: 'buy', rule: 'srBounce', values };
  if (pos >= 1 - zone && cur.c < cur.o) return { id: 'supportResistance', signal: 'sell', rule: 'srReject', values };
  return { id: 'supportResistance', signal: 'neutral', rule: 'srMiddle', values };
}

export function runAll(candles: Candle[]): StrategyResult[] {
  return [trend(candles), momentum(candles), meanReversion(candles), breakout(candles), supportResistance(candles)];
}

/** At least 3 of 5 strategies agreeing (and outnumbering the other side) makes a consensus. */
export function consensus(results: StrategyResult[]): { signal: Signal; agree: number; total: number } {
  const buys = results.filter((x) => x.signal === 'buy').length;
  const sells = results.filter((x) => x.signal === 'sell').length;
  const total = results.length;
  if (buys >= 3 && buys > sells) return { signal: 'buy', agree: buys, total };
  if (sells >= 3 && sells > buys) return { signal: 'sell', agree: sells, total };
  return { signal: 'neutral', agree: Math.max(buys, sells), total };
}
