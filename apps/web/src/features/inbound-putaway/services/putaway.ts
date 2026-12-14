'use client';
import type { PutawayListQuery, PutawayReceiptDto, ReceiptDto } from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const QUEUE = '/api/v1/inbound/putaway';
const RECEIPTS = '/api/v1/inbound/receipts';

export const putawayKeys = {
  all: ['inbound-putaway'] as const,
  list: (q: Partial<PutawayListQuery>) => ['inbound-putaway', 'list', q] as const,
};

export const fetchPutawayQueue = (q: Partial<PutawayListQuery>) =>
  api<PutawayReceiptDto[]>(`${QUEUE}?${qs(q)}`);

export const putawayLineApi = (receiptId: string, lineId: string, location_id: string) =>
  api<ReceiptDto>(`${RECEIPTS}/${receiptId}/lines/${lineId}/putaway`, {
    method: 'POST',
    json: { location_id },
  }).then((r) => r.data);

export const confirmReceiptApi = (id: string) =>
  api<ReceiptDto>(`${RECEIPTS}/${id}/confirm`, { method: 'POST' }).then((r) => r.data);
