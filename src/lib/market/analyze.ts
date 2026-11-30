import { ema } from '../engine/indicators';
import { consensus, runAll, type Signal, type StrategyResult } from '../engine/strategies';
import { INSTRUMENTS, type Market, type Timeframe } from './instruments';
import { getProvider } from './providers';

export type InstrumentAnalysis = {
  symbol: string;
  market: Market;
  last: number;
  changePct: number;
  /** Last 60 closes, for the sparkline */
  spark: number[];
  /** Last 60 candles and the EMA 50 under them, for the candle chart */
  chart: { o: number; h: number; l: number; c: number }[];
  ema50: number[];
  results: StrategyResult[];
  consensus: { signal: Signal; agree: number; total: number };
  error?: string;
};

export type AnalysisResponse = {
  timeframe: Timeframe;
  provider: string;
  demo: boolean;
  generatedAt: string;
  instruments: InstrumentAnalysis[];
};

const CANDLES = 300; // EMA 200 needs 200+, the rest is warm-up

export async function analyzeAll(tf: Timeframe): Promise<AnalysisResponse> {
  const provider = getProvider();
  const instruments = await Promise.all(
    INSTRUMENTS.map(async (inst): Promise<InstrumentAnalysis> => {
      try {
        const candles = await provider.candles(inst, tf, CANDLES);
        const results = runAll(candles);
        const last = candles.at(-1)!.c;
        const prev = candles.at(-2)?.c ?? last;
        return {
          symbol: inst.symbol,
          market: inst.market,
          last,
          changePct: prev ? ((last - prev) / prev) * 100 : 0,
          spark: candles.slice(-60).map((x) => x.c),
          chart: candles.slice(-60).map(({ o, h, l, c }) => ({ o, h, l, c })),
          ema50: ema(candles.map((x) => x.c), 50).slice(-60),
          results,
          consensus: consensus(results),
        };
      } catch (e) {
        return {
          symbol: inst.symbol,
          market: inst.market,
          last: NaN,
          changePct: 0,
          spark: [],
          chart: [],
          ema50: [],
          results: [],
          consensus: { signal: 'neutral', agree: 0, total: 5 },
          error: e instanceof Error ? e.message : 'unknown error',
        };
      }
    }),
  );
  return { timeframe: tf, provider: provider.name, demo: provider.demo, generatedAt: new Date().toISOString(), instruments };
}
