import type { Candle } from '../engine/indicators';
import type { Instrument, Timeframe } from './instruments';

export interface MarketDataProvider {
  readonly name: string;
  readonly demo: boolean;
  candles(inst: Instrument, tf: Timeframe, count: number): Promise<Candle[]>;
}

const TF_MS: Record<Timeframe, number> = { '1h': 3_600_000, '4h': 14_400_000, '1day': 86_400_000 };

/** Deterministic synthetic candles. Used when no API key is set. NOT real prices. */
export class DemoProvider implements MarketDataProvider {
  readonly name = 'demo';
  readonly demo = true;

  async candles(inst: Instrument, tf: Timeframe, count: number): Promise<Candle[]> {
    let seed = 0;
    for (const ch of inst.symbol + tf) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const step = TF_MS[tf];
    const end = Math.floor(Date.now() / step) * step;
    const vol = 0.004 * Math.sqrt(step / TF_MS['1h']);
    const drift = (rand() - 0.5) * vol * 0.3;
    const out: Candle[] = [];
    let p = inst.demoBase;
    for (let i = count - 1; i >= 0; i--) {
      const o = p;
      const c = o * (1 + drift + (rand() - 0.5) * 2 * vol);
      const h = Math.max(o, c) * (1 + rand() * vol * 0.5);
      const l = Math.min(o, c) * (1 - rand() * vol * 0.5);
      out.push({ t: end - i * step, o, h, l, c });
      p = c;
    }
    return out;
  }
}

/** https://twelvedata.com/docs — time_series endpoint, 1 credit per symbol. */
export class TwelveDataProvider implements MarketDataProvider {
  readonly name = 'twelvedata';
  readonly demo = false;
  constructor(private apiKey: string) {}

  async candles(inst: Instrument, tf: Timeframe, count: number): Promise<Candle[]> {
    const url = new URL('https://api.twelvedata.com/time_series');
    url.searchParams.set('symbol', inst.providerSymbol);
    url.searchParams.set('interval', tf);
    url.searchParams.set('outputsize', String(count));
    url.searchParams.set('order', 'asc');
    url.searchParams.set('timezone', 'UTC');
    const res = await fetch(url, {
      headers: { Authorization: `apikey ${this.apiKey}` },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Twelve Data HTTP ${res.status} for ${inst.symbol}`);
    const json = (await res.json()) as {
      status?: string;
      message?: string;
      values?: { datetime: string; open: string; high: string; low: string; close: string }[];
    };
    if (json.status === 'error' || !json.values) throw new Error(json.message ?? `No data for ${inst.symbol}`);
    return json.values.map((v) => ({
      t: Date.parse(v.datetime.includes(' ') ? v.datetime.replace(' ', 'T') + 'Z' : v.datetime + 'T00:00:00Z'),
      o: +v.open,
      h: +v.high,
      l: +v.low,
      c: +v.close,
    }));
  }
}

export function getProvider(): MarketDataProvider {
  const key = process.env.TWELVEDATA_API_KEY;
  return key ? new TwelveDataProvider(key) : new DemoProvider();
}
