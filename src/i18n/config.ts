export const LOCALES = ['en', 'ar', 'he'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'ar';
export const RTL: Record<Locale, boolean> = { en: false, ar: true, he: true };
export const LOCALE_LABEL: Record<Locale, string> = { en: 'EN', ar: 'عربي', he: 'עברית' };
export const isLocale = (x: string): x is Locale => (LOCALES as readonly string[]).includes(x);

/** Replace {name} placeholders with values. */
export function fmt(template: string, values: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => {
    if (!(k in values)) return `{${k}}`;
    const v = values[k];
    const text = typeof v === 'number' ? fmtNum(v) : v;
    // Unicode isolates keep numbers in the right place inside Arabic/Hebrew sentences.
    return `\u2068${text}\u2069`;
  });
}

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return String(n);
  const d = Math.abs(n) >= 10 ? 2 : 4;
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
}
