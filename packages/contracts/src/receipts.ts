import { z } from 'zod';
import { listQuery, uuid } from './common';
import { PRODUCT_TRACEABILITIES, type ProductTraceability } from './products';

export const OPERATION_STATUSES = ['DRAFT', 'READY', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];

export const OP_LINE_STATUSES = ['PENDING', 'DONE', 'CANCELLED'] as const;
export type OpLineStatus = (typeof OP_LINE_STATUSES)[number];

export const HU_STATUSES = ['PENDING', 'INTACT', 'BROKEN', 'SHIPPED', 'EMPTY', 'VOID'] as const;
export type HuStatus = (typeof HU_STATUSES)[number];

/** GET /inbound/receipts */
export const receiptListQuery = listQuery.extend({
  status: z.enum(OPERATION_STATUSES).optional(),
  warehouse_id: uuid.optional(),
});
export type ReceiptListQuery = z.infer<typeof receiptListQuery>;

export const receiptCreate = z.object({
  warehouse_id: uuid,
  partner_id: uuid.optional(),
  note: z.string().trim().max(2000).optional(),
});
export type ReceiptCreate = z.infer<typeof receiptCreate>;

export const receiptUpdate = z.object({
  partner_id: uuid.nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
});
export type ReceiptUpdate = z.infer<typeof receiptUpdate>;

export const receiptLineCreate = z.object({
  product_id: uuid,
  qty: z.coerce.number().positive(),
  uom_id: uuid.optional(),
});
export type ReceiptLineCreate = z.infer<typeof receiptLineCreate>;

export const receiptPutaway = z.object({
  location_id: uuid,
});
export type ReceiptPutaway = z.infer<typeof receiptPutaway>;

/** GET /inbound/putaway — receipt yang sudah submit, belum DONE */
export const putawayListQuery = listQuery.extend({
  warehouse_id: uuid.optional(),
});
export type PutawayListQuery = z.infer<typeof putawayListQuery>;

export type ReceiptLineDto = {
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
  to_location: { id: string; code: string } | null;
  status: OpLineStatus;
};

export type ReceiptDto = {
  id: string;
  ref_no: string;
  status: OperationStatus;
  warehouse: { id: string; code: string; name: string };
  partner: { id: string; code: string; name: string } | null;
  operation_type: { id: string; code: string; name: string };
  lines: ReceiptLineDto[];
  submitted_at: string | null;
  confirmed_at: string | null;
  created_at: string;
};

export type PutawayReceiptDto = Pick<
  ReceiptDto,
  'id' | 'ref_no' | 'status' | 'warehouse' | 'submitted_at' | 'lines'
>;