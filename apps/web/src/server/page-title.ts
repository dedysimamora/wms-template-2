import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/** Judul tab = teks menu yang sama dengan sidebar, supaya keduanya tidak bisa berbeda. */
export const pageTitle = (menuCode: string) => async (): Promise<Metadata> => ({
  title: (await getTranslations('nav'))(menuCode),
});
