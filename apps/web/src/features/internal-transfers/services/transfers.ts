'use client';
import type {
  TransferCreate,
  TransferDto,
  TransferLineCreate,
  TransferListQuery,
  TransferSetFrom,
  TransferSetTo,
} from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/internal/transfers';

export const transferKeys = {
  all: ['internal-transfers'] as const,
  list: (q: Partial<TransferListQuery>) => ['internal-transfers', 'list', q] as const,
  detail: (id: string) => ['internal-transfers', id] as const,
};

export const fetchTransfers = (q: Partial<TransferListQuery>) =>
  api<TransferDto[]>(`${PATH}?${qs(q)}`);

export const fetchTransfer = (id: string) =>
  api<TransferDto>(`${PATH}/${id}`).then((r) => r.data);

export const createTransferApi = (p: TransferCreate) =>
  api<TransferDto>(PATH, { method: 'POST', json: p }).then((r) => r.data);

export const addTransferLineApi = (id: string, p: TransferLineCreate) =>
  api<TransferDto>(`${PATH}/${id}/lines`, { method: 'POST', json: p }).then((r) => r.data);

export const deleteTransferLineApi = (id: string, lineId: string) =>
  api<TransferDto>(`${PATH}/${id}/lines/${lineId}`, { method: 'DELETE' }).then((r) => r.data);

export const setFromApi = (id: string, lineId: string, p: TransferSetFrom) =>
  api<TransferDto>(`${PATH}/${id}/lines/${lineId}/from`, { method: 'POST', json: p }).then(
    (r) => r.data,
  );

export const setToApi = (id: string, lineId: string, p: TransferSetTo) =>
  api<TransferDto>(`${PATH}/${id}/lines/${lineId}/to`, { method: 'POST', json: p }).then(
    (r) => r.data,
  );

export const confirmTransferApi = (id: string) =>
  api<TransferDto>(`${PATH}/${id}/confirm`, { method: 'POST' }).then((r) => r.data);
