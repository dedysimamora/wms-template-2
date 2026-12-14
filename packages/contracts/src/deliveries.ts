import { z } from 'zod';
import { listQuery, uuid } from './common';
import type { OpLineStatus, OperationStatus, HuStatus } from './receipts';
import type { ProductTraceability } from './products';

/** GET /outbound/picking */
export const deliveryListQuery = listQuery.extend({
  status: z
    .enum(['DRAFT', 'READY', 'IN_PROGRESS', 'DONE', 'CANCELLED'])
    .optional(),
  warehouse_id: uuid.optional(),
});
export type DeliveryListQuery = z.infer<typeof deliveryListQuery>;

export const deliveryCreate = z.object({
  warehouse_id: uuid,
  partner_id: uuid.optional(),
  note: z.string().trim().max(2000).optional(),
});
export type DeliveryCreate = z.infer<typeof deliveryCreate>;

export const deliveryUpdate = z.object({
  partner_id: uuid.nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
});
export type DeliveryUpdate = z.infer<typeof deliveryUpdate>;

export const deliveryLineCreate = z.object({
  product_id: uuid,
  qty: z.coerce.number().positive(),
  uom_id: uuid.optional(),
});
export type DeliveryLineCreate = z.infer<typeof deliveryLineCreate>;

/** POST …/lines/{lineId}/allocate — pilih bin sumber */
export const deliveryAllocate = z.object({
  location_id: uuid,
});
export type DeliveryAllocate = z.infer<typeof deliveryAllocate>;

/** GET /outbound/deliveries — antrian READY siap confirm */
export const deliveryQueueQuery = listQuery.extend({
  warehouse_id: uuid.optional(),
});
export type DeliveryQueueQuery = z.infer<typeof deliveryQueueQuery>;

export type DeliveryLineDto = {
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
  status: OpLineStatus;
};

export type DeliveryDto = {
  id: string;
  ref_no: string;
  status: OperationStatus;
  warehouse: { id: string; code: string; name: string };
  partner: { id: string; code: string; name: string } | null;
  operation_type: { id: string; code: string; name: string };
  lines: DeliveryLineDto[];
  submitted_at: string | null;
  confirmed_at: string | null;
  created_at: string;
};

export type DeliveryQueueDto = Pick<
  DeliveryDto,
  'id' | 'ref_no' | 'status' | 'warehouse' | 'submitted_at' | 'lines'
>;
