'use client';
import { fetchPutawayQueue, putawayKeys } from '@/features/inbound-putaway/services/putaway';
import { fetchReceipts, receiptKeys } from '@/features/inbound-receipts/services/receipts';
import { fetchTransfers, transferKeys } from '@/features/internal-transfers/services/transfers';
import {
  deliveryKeys,
  fetchDeliveryQueue,
} from '@/features/outbound-deliveries/services/deliveries';
import { fetchDeliveries, pickingKeys } from '@/features/outbound-picking/services/picking';
import type { Paged } from '@/services/http';
import type { WorkQueue } from '../work-queues';

type Source = {
  /** Tujuan menampilkan dokumen yang sama dengan yang dihitung. */
  href: string;
  queryKey: readonly unknown[];
  queryFn: () => Promise<Paged<unknown[]>>;
};

// Yang dibutuhkan hanya `meta.total`, jadi cukup satu baris per permintaan.
const one = { page: 1, per_page: 1 };
const draft = { ...one, status: 'DRAFT' as const };

export const WORK_SOURCES: Record<WorkQueue, Source> = {
  inbound_receipts: {
    href: '/inbound/receipts?status=DRAFT',
    queryKey: receiptKeys.list(draft),
    queryFn: () => fetchReceipts(draft),
  },
  inbound_putaway: {
    href: '/inbound/putaway',
    queryKey: putawayKeys.list(one),
    queryFn: () => fetchPutawayQueue(one),
  },
  outbound_picking: {
    href: '/outbound/picking?status=DRAFT',
    queryKey: pickingKeys.list(draft),
    queryFn: () => fetchDeliveries(draft),
  },
  outbound_deliveries: {
    href: '/outbound/deliveries',
    queryKey: deliveryKeys.list(one),
    queryFn: () => fetchDeliveryQueue(one),
  },
  internal_transfers: {
    href: '/internal/transfers?status=DRAFT',
    queryKey: transferKeys.list(draft),
    queryFn: () => fetchTransfers(draft),
  },
};
