'use client';
import type { StockListQuery, StockQuantDto } from '@wms/contracts';
import { qs } from '@/lib/qs';
import { api } from '@/services/http';

const PATH = '/api/v1/inventory/stock';

export const stockKeys = {
  all: ['inventory-stock'] as const,
  list: (q: Partial<StockListQuery>) => ['inventory-stock', 'list', q] as const,
};

export const fetchStock = (q: Partial<StockListQuery>) =>
  api<StockQuantDto[]>(`${PATH}?${qs(q)}`);
