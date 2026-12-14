'use client';
import type {
  DeliveryAllocate,
  DeliveryCreate,
  DeliveryDto,
  DeliveryLineCreate,
  DeliveryListQuery,
} from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/outbound/picking';

export const pickingKeys = {
  all: ['outbound-picking'] as const,
  list: (q: Partial<DeliveryListQuery>) => ['outbound-picking', 'list', q] as const,
  detail: (id: string) => ['outbound-picking', id] as const,
};

export const fetchDeliveries = (q: Partial<DeliveryListQuery>) =>
  api<DeliveryDto[]>(`${PATH}?${qs(q)}`);

export const fetchDelivery = (id: string) =>
  api<DeliveryDto>(`${PATH}/${id}`).then((r) => r.data);

export const createDeliveryApi = (p: DeliveryCreate) =>
  api<DeliveryDto>(PATH, { method: 'POST', json: p }).then((r) => r.data);

export const addDeliveryLineApi = (id: string, p: DeliveryLineCreate) =>
  api<DeliveryDto>(`${PATH}/${id}/lines`, { method: 'POST', json: p }).then((r) => r.data);

export const deleteDeliveryLineApi = (id: string, lineId: string) =>
  api<DeliveryDto>(`${PATH}/${id}/lines/${lineId}`, { method: 'DELETE' }).then((r) => r.data);

export const allocateLineApi = (id: string, lineId: string, p: DeliveryAllocate) =>
  api<DeliveryDto>(`${PATH}/${id}/lines/${lineId}/allocate`, { method: 'POST', json: p }).then(
    (r) => r.data,
  );

export const markReadyApi = (id: string) =>
  api<DeliveryDto>(`${PATH}/${id}/ready`, { method: 'POST' }).then((r) => r.data);
