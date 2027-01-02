import { cookies } from 'next/headers';
import { normalizeLanguage } from './translations';

/** The visitor's language on the server, with a picker between the two words. */
export async function serverLanguage() {
  const lang = normalizeLanguage((await cookies()).get('infinity-language')?.value);
  return { lang, t: (en: string, ar: string) => (lang === 'ar' ? ar : en) };
}
