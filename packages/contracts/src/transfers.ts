import { z } from 'zod';
import { listQuery, uuid } from './common';
import type { OpLineStatus, OperationStatus, HuStatus } from './receipts';
import type { ProductTraceability } from './products';

/** GET /internal/transfers */
export const transferListQuery = listQuery.extend({
  status: z
    .enum(['DRAFT', 'READY', 'IN_PROGRESS', 'DONE', 'CANCELLED'])
    .optional(),
  warehouse_id: uuid.optional(),
});
export type TransferListQuery = z.infer<typeof transferListQuery>;

export const transferCreate = z.object({
  warehouse_id: uuid,
  note: z.string().trim().max(2000).optional(),
});
export type TransferCreate = z.infer<typeof transferCreate>;

export const transferUpdate = z.object({
  note: z.string().trim().max(2000).nullable().optional(),
});
export type TransferUpdate = z.infer<typeof transferUpdate>;

export const transferLineCreate = z.object({
  product_id: uuid,
  qty: z.coerce.number().positive(),
  uom_id: uuid.optional(),
});
export type TransferLineCreate = z.infer<typeof transferLineCreate>;

/** POST …/lines/{lineId}/from — bin sumber */
export const transferSetFrom = z.object({
  location_id: uuid,
});
export type TransferSetFrom = z.infer<typeof transferSetFrom>;

/** POST …/lines/{lineId}/to — bin tujuan */
export const transferSetTo = z.object({
  location_id: uuid,
});
export type TransferSetTo = z.infer<typeof transferSetTo>;

export type TransferLineDto = {
  id: string;
  product: {
    id: string;
    code: string;
    name: string;
    traceability: ProductTraceability;
  };
  qty: string;
  qty_base: string;
  uom: { id: string; code: string; name: string };
  hu: { id: string; code: string; status: HuStatus } | null;
  from_location: { id: string; code: string } | null;
  to_location: { id: string; code: string } | null;
  status: OpLineStatus;
};

export type TransferDto = {
  id: string;
  ref_no: string;
  status: OperationStatus;
  warehouse: { id: string; code: string; name: string };
  operation_type: { id: string; code: string; name: string };
  lines: TransferLineDto[];
  confirmed_at: string | null;
  created_at: string;
};
