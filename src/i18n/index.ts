import { ar } from './ar';
import type { Locale } from './config';
import { en, type Dict } from './en';
import { he } from './he';

const DICTS: Record<Locale, Dict> = { en, ar, he };
export const getDictionary = (locale: Locale): Dict => DICTS[locale];
export type { Dict };
