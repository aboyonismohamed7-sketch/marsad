import { analyzeAll, type AnalysisResponse } from '@/lib/market/analyze';
import { TIMEFRAMES, type Timeframe } from '@/lib/market/instruments';

// Small in-memory cache so repeated dashboard loads don't burn API credits.
const TTL_MS: Record<Timeframe, number> = { '1h': 5 * 60_000, '4h': 15 * 60_000, '1day': 60 * 60_000 };
const cache = new Map<Timeframe, { at: number; data: Promise<AnalysisResponse> }>();

export async function GET(request: Request) {
  const tfParam = new URL(request.url).searchParams.get('tf') ?? '4h';
  if (!TIMEFRAMES.includes(tfParam as Timeframe)) {
    return Response.json({ error: `tf must be one of ${TIMEFRAMES.join(', ')}` }, { status: 400 });
  }
  const tf = tfParam as Timeframe;
  const hit = cache.get(tf);
  if (!hit || Date.now() - hit.at > TTL_MS[tf]) {
    const data = analyzeAll(tf);
    cache.set(tf, { at: Date.now(), data });
    data.catch(() => cache.delete(tf));
  }
  const data = await cache.get(tf)!.data;
  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
}
