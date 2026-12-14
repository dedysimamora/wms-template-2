'use client';
import type { DeliveryDto, DeliveryQueueDto, DeliveryQueueQuery } from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/outbound/deliveries';

export const deliveryKeys = {
  all: ['outbound-deliveries'] as const,
  list: (q: Partial<DeliveryQueueQuery>) => ['outbound-deliveries', 'list', q] as const,
};

export const fetchDeliveryQueue = (q: Partial<DeliveryQueueQuery>) =>
  api<DeliveryQueueDto[]>(`${PATH}?${qs(q)}`);

export const confirmDeliveryApi = (id: string) =>
  api<DeliveryDto>(`${PATH}/${id}/confirm`, { method: 'POST' }).then((r) => r.data);
