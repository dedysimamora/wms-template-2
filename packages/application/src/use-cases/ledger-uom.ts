import { DomainError } from '@wms/domain';
import type { Repos } from '../ports';

/**
 * UOM untuk `stock_move`. Qty di ledger selalu qty base, jadi satuannya UOM produk, bukan UOM baris dokumen:
 * 1,5 KG untuk produk bersatuan gram dicatat 1500 G, bukan 1500 KG.
 */
export async function ledgerUomId(r: Repos, productId: string): Promise<string> {
  const product = await r.products.findById(productId);
  if (!product) throw new DomainError('NOT_FOUND', undefined, 'Produk tidak ditemukan');
  return product.uom.id;
}
