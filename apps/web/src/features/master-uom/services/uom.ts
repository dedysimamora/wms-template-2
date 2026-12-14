'use client';
import type {
  UomCategoryCreate,
  UomCategoryDto,
  UomCategoryUpdate,
  UomConvertInput,
  UomConvertResult,
  UomCreate,
  UomDto,
  UomListQuery,
  UomOptionDto,
  UomUpdate,
} from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/master/uom';

export const uomKeys = {
  all: ['master-uom'] as const,
  list: (q: Partial<UomListQuery>) => ['master-uom', 'list', q] as const,
  categories: ['master-uom', 'categories'] as const,
  options: ['master-uom', 'options'] as const,
};

export const fetchUomList = (q: Partial<UomListQuery>) => api<UomDto[]>(`${PATH}?${qs(q)}`);

export const fetchUomCategories = () =>
  api<UomCategoryDto[]>(`${PATH}/categories`).then((r) => r.data);

export const fetchUomOptions = () =>
  api<UomOptionDto[]>(`${PATH}?options=true`).then((r) => r.data);

export const createUomApi = (p: UomCreate) =>
  api<UomDto>(PATH, { method: 'POST', json: p }).then((r) => r.data);

export const updateUomApi = ({ id, ...p }: UomUpdate & { id: string }) =>
  api<UomDto>(`${PATH}/${id}`, { method: 'PATCH', json: p }).then((r) => r.data);

export const deleteUomApi = (id: string) =>
  api<{ id: string; deleted: boolean }>(`${PATH}/${id}`, { method: 'DELETE' }).then((r) => r.data);

export const createUomCategoryApi = (p: UomCategoryCreate) =>
  api<UomCategoryDto>(`${PATH}/categories`, { method: 'POST', json: p }).then((r) => r.data);

export const updateUomCategoryApi = ({ id, ...p }: UomCategoryUpdate & { id: string }) =>
  api<UomCategoryDto>(`${PATH}/categories/${id}`, { method: 'PATCH', json: p }).then((r) => r.data);

export const deleteUomCategoryApi = (id: string) =>
  api<{ id: string; deleted: boolean }>(`${PATH}/categories/${id}`, { method: 'DELETE' }).then(
    (r) => r.data,
  );

export const convertUomApi = (p: UomConvertInput) =>
  api<UomConvertResult>(`${PATH}/convert`, { method: 'POST', json: p }).then((r) => r.data);
