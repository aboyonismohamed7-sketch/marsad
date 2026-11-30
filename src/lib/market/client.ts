import type { AnalysisResponse } from './analyze';
import type { Timeframe } from './instruments';

/**
 * Loads the analysis in the browser.
 * Normal build: calls the server API.
 * Static preview build (NEXT_PUBLIC_STATIC_PREVIEW=1, no server): runs the engine on demo data in the browser.
 */
export async function fetchAnalysis(tf: Timeframe): Promise<AnalysisResponse> {
  if (process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1') {
    const { analyzeAll } = await import('./analyze');
    return analyzeAll(tf);
  }
  const res = await fetch(`/api/signals?tf=${tf}`);
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as AnalysisResponse;
}
