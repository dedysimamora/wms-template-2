import { StockFeature } from '@/features/inventory-stock';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('inventory_stock');

export default async function InventoryStockPage() {
  await requirePageAccess('inventory_stock');
  return <StockFeature />;
}
