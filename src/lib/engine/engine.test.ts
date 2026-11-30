import { describe, expect, it } from 'vitest';
import { bollinger, ema, macd, rsi, sma, type Candle } from './indicators';
import { breakout, consensus, meanReversion, momentum, runAll, supportResistance, trend } from './strategies';

const toCandles = (closes: number[]): Candle[] =>
  closes.map((c, i) => ({ t: i, o: i ? closes[i - 1] : c, h: Math.max(c, i ? closes[i - 1] : c), l: Math.min(c, i ? closes[i - 1] : c), c }));
const line = (n: number, from: number, step: number) => Array.from({ length: n }, (_, i) => from + i * step);

describe('indicators', () => {
  it('sma averages the window', () => {
    expect(sma([1, 2, 3, 4], 2).slice(1)).toEqual([1.5, 2.5, 3.5]);
  });
  it('ema is seeded with sma and follows a constant series', () => {
    const e = ema([5, 5, 5, 5, 5], 3);
    expect(Number.isNaN(e[1])).toBe(true);
    expect(e[2]).toBe(5);
    expect(e[4]).toBe(5);
  });
  it('ema matches a hand-computed value', () => {
    // seed = (1+2+3)/3 = 2 ; k = 0.5 ; next = 4*0.5 + 2*0.5 = 3
    expect(ema([1, 2, 3, 4], 3)[3]).toBe(3);
  });
  it('rsi is 100 on a straight rise and 0 on a straight fall', () => {
    expect(rsi(line(30, 1, 1)).at(-1)).toBe(100);
    expect(rsi(line(30, 100, -1)).at(-1)).toBe(0);
  });
  it('macd line is positive in an uptrend', () => {
    const m = macd(line(60, 10, 0.5));
    expect(m.line.at(-1)!).toBeGreaterThan(0);
  });
  it('bollinger bands collapse on a flat series', () => {
    const b = bollinger(new Array(25).fill(10));
    expect(b.upper.at(-1)).toBe(10);
    expect(b.lower.at(-1)).toBe(10);
  });
});

describe('strategies', () => {
  it('trend: buy in a steady uptrend, sell in a downtrend, neutral without data', () => {
    expect(trend(toCandles(line(250, 100, 0.5))).signal).toBe('buy');
    expect(trend(toCandles(line(250, 300, -0.5))).signal).toBe('sell');
    expect(trend(toCandles(line(50, 100, 1))).rule).toBe('insufficientData');
  });

  it('momentum: buy when an uptrend accelerates', () => {
    const closes = [...new Array(40).fill(100), ...Array.from({ length: 20 }, (_, i) => 100 + i * i * 0.05)];
    expect(momentum(toCandles(closes)).signal).toBe('buy');
  });

  it('meanReversion: buy when oversold, sell when overbought', () => {
    expect(meanReversion(toCandles(line(30, 100, -1))).signal).toBe('buy');
    expect(meanReversion(toCandles(line(30, 100, 1))).signal).toBe('sell');
  });

  it('breakout: buy on a close above the band after a squeeze', () => {
    const noisy = Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i) * 3);
    const tight = Array.from({ length: 25 }, (_, i) => 100 + Math.sin(i) * 0.1);
    const res = breakout(toCandles([...noisy, ...tight, 104]));
    expect(res.signal).toBe('buy');
  });

  it('supportResistance: breakout above the range is a buy', () => {
    const range = Array.from({ length: 25 }, (_, i) => 100 + (i % 2 ? 2 : -2));
    expect(supportResistance(toCandles([...range, 110])).signal).toBe('buy');
    expect(supportResistance(toCandles([...range, 90])).signal).toBe('sell');
  });

  it('consensus needs 3 of 5 agreeing', () => {
    const all = runAll(toCandles(line(250, 100, 0.5)));
    expect(all).toHaveLength(5);
    const mk = (s: ('buy' | 'sell' | 'neutral')[]) => s.map((signal) => ({ id: 'trend' as const, signal, rule: '', values: {} }));
    expect(consensus(mk(['buy', 'buy', 'buy', 'sell', 'neutral'])).signal).toBe('buy');
    expect(consensus(mk(['buy', 'buy', 'sell', 'sell', 'neutral'])).signal).toBe('neutral');
    expect(consensus(mk(['sell', 'sell', 'sell', 'sell', 'buy']))).toEqual({ signal: 'sell', agree: 4, total: 5 });
  });
});
