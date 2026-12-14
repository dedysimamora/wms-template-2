/** Menu yang punya antrean pekerjaan, diurutkan menurut alur barang. Dipakai server & klien. */
export const WORK_QUEUES = [
  'inbound_receipts',
  'inbound_putaway',
  'outbound_picking',
  'outbound_deliveries',
  'internal_transfers',
] as const;
export type WorkQueue = (typeof WORK_QUEUES)[number];
