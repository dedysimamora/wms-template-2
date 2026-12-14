import { z } from 'zod';
import { listQuery, uuid } from './common';

/**
 * Kontrak Stock on Hand (`inventory_stock`) — FR-INV-1 (slice baca quant).
 * Qty selalu base UOM produk; display sederhana = satu level (UOM produk).
 */

export const QUANT_STATUSES = ['AVAILABLE', 'RESERVED', 'QUARANTINE', 'DAMAGED'] as const;
export type QuantStatus = (typeof QUANT_STATUSES)[number];

export const stockListQuery = listQuery.extend({
  warehouse_id: uuid.optional(),
  location_id: uuid.optional(),
  product_id: uuid.optional(),
  status: z.enum(QUANT_STATUSES).optional(),
});
export type StockListQuery = z.infer<typeof stockListQuery>;

export type StockQuantDto = {
  id: string;
  product: { id: string; code: string; name: string; barcode: string | null };
  location: {
    id: string;
    code: string;
    type: string;
    warehouse: { id: string; code: string; name: string } | null;
  };
  batch: { id: string; batch_no: string } | null;
  hu: { id: string; code: string; hu_type: string; status: string } | null;
  status: QuantStatus;
  /** Qty on-hand dalam base UOM (string desimal). */
  qty_base: string;
  uom: { id: string; code: string; name: string };
};
