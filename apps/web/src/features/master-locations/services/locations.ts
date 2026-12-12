'use client';
import type {
  LocationCreate,
  LocationDto,
  LocationListQuery,
  LocationUpdate,
} from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/master/locations';

export const locationKeys = {
  all: ['master-locations'] as const,
  list: (q: Partial<LocationListQuery>) => ['master-locations', 'list', q] as const,
};

export const fetchLocations = (q: Partial<LocationListQuery>) =>
  api<LocationDto[]>(`${PATH}?${qs(q)}`);

export const createLocationApi = (p: LocationCreate) =>
  api<LocationDto>(PATH, { method: 'POST', json: p }).then((r) => r.data);

export const updateLocationApi = ({ id, ...p }: LocationUpdate & { id: string }) =>
  api<LocationDto>(`${PATH}/${id}`, { method: 'PATCH', json: p }).then((r) => r.data);

export const deleteLocationApi = (id: string) =>
  api<{ id: string; deleted: boolean; deactivated: boolean }>(`${PATH}/${id}`, {
    method: 'DELETE',
  }).then((r) => r.data);
