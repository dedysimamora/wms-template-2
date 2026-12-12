'use client';
import type {
  SiteCreate,
  SiteDto,
  SiteUpdate,
  WarehouseCreate,
  WarehouseDto,
  WarehouseOptionDto,
  WarehouseUpdate,
} from '@wms/contracts';
import { api } from '@/services/http';

const SITES = '/api/v1/master/sites';
const WAREHOUSES = '/api/v1/master/warehouses';

export const sitesKeys = {
  all: ['master-sites'] as const,
  list: ['master-sites', 'list'] as const,
  warehouses: ['master-sites', 'warehouses'] as const,
};

export const fetchSites = () => api<SiteDto[]>(SITES).then((r) => r.data);

export const createSiteApi = (p: SiteCreate) =>
  api<SiteDto>(SITES, { method: 'POST', json: p }).then((r) => r.data);

export const updateSiteApi = ({ id, ...p }: SiteUpdate & { id: string }) =>
  api<SiteDto>(`${SITES}/${id}`, { method: 'PATCH', json: p }).then((r) => r.data);

export const deleteSiteApi = (id: string) =>
  api<{ id: string; deleted: boolean }>(`${SITES}/${id}`, { method: 'DELETE' }).then((r) => r.data);

export const fetchWarehouseOptions = () =>
  api<WarehouseOptionDto[]>(WAREHOUSES).then((r) => r.data);

export const createWarehouseApi = (p: WarehouseCreate) =>
  api<WarehouseDto>(WAREHOUSES, { method: 'POST', json: p }).then((r) => r.data);

export const updateWarehouseApi = ({ id, ...p }: WarehouseUpdate & { id: string }) =>
  api<WarehouseDto>(`${WAREHOUSES}/${id}`, { method: 'PATCH', json: p }).then((r) => r.data);

export const deleteWarehouseApi = (id: string) =>
  api<{ id: string; deleted: boolean }>(`${WAREHOUSES}/${id}`, { method: 'DELETE' }).then(
    (r) => r.data,
  );
