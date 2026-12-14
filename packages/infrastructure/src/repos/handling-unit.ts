import { eq } from 'drizzle-orm';
import { schema } from '@wms/db';
import type { Tx } from './tx';

const { handlingUnit, quant } = schema;

/** Apakah LPN masih berisi stok, di bin dan status mana pun. */
export async function huHasStock(tx: Tx, huId: string): Promise<boolean> {
  const [r] = await tx.select({ id: quant.id }).from(quant).where(eq(quant.huId, huId)).limit(1);
  return !!r;
}

/** LPN tidak lagi ada di gudang: terkirim utuh (SHIPPED) atau habis (EMPTY). */
export async function closeHu(tx: Tx, huId: string, status: 'SHIPPED' | 'EMPTY') {
  await tx.update(handlingUnit).set({ status, locationId: null }).where(eq(handlingUnit.id, huId));
}
