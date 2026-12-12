import { StockFeature } from '@/features/inventory-stock';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Stock on Hand' };

export default async function InventoryStockPage() {
  await requirePageAccess('inventory_stock');
  return <StockFeature />;
}
