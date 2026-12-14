'use client';
import type {
  ReceiptCreate,
  ReceiptDto,
  ReceiptLineCreate,
  ReceiptListQuery,
  ReceiptUpdate,
} from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/inbound/receipts';

export const receiptKeys = {
  all: ['inbound-receipts'] as const,
  list: (q: Partial<ReceiptListQuery>) => ['inbound-receipts', 'list', q] as const,
  detail: (id: string) => ['inbound-receipts', id] as const,
};

export const fetchReceipts = (q: Partial<ReceiptListQuery>) =>
  api<ReceiptDto[]>(`${PATH}?${qs(q)}`);

export const fetchReceipt = (id: string) =>
  api<ReceiptDto>(`${PATH}/${id}`).then((r) => r.data);

export const createReceiptApi = (p: ReceiptCreate) =>
  api<ReceiptDto>(PATH, { method: 'POST', json: p }).then((r) => r.data);

export const updateReceiptApi = ({ id, ...p }: ReceiptUpdate & { id: string }) =>
  api<ReceiptDto>(`${PATH}/${id}`, { method: 'PATCH', json: p }).then((r) => r.data);

export const addReceiptLineApi = (id: string, p: ReceiptLineCreate) =>
  api<ReceiptDto>(`${PATH}/${id}/lines`, { method: 'POST', json: p }).then((r) => r.data);

export const deleteReceiptLineApi = (id: string, lineId: string) =>
  api<ReceiptDto>(`${PATH}/${id}/lines/${lineId}`, { method: 'DELETE' }).then((r) => r.data);

export const submitReceiptApi = (id: string) =>
  api<ReceiptDto>(`${PATH}/${id}/submit`, { method: 'POST' }).then((r) => r.data);