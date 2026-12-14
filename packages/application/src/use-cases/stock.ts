/**
 * Use-case menu `inventory_stock` — Inventory → Stock on Hand (FR-INV-1, baca saja).
 */
import type { StockListQuery } from '@wms/contracts';
import type { UnitOfWork } from '../ports';
import { authorize } from './authorize';

const MENU = 'inventory_stock';

export async function listStock(uow: UnitOfWork, actor: string, q: StockListQuery) {
  return uow.run(async (r) => {
    await authorize(r, actor, MENU, 'view');
    return r.stock.list(q);
  });
}
