'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { QuantStatus, StockQuantDto } from '@wms/contracts';
import { QUANT_STATUSES } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DataTable } from '@/components/blocks/data-table';
import { PageHeader } from '@/components/blocks/page-header';
import { Input, Select } from '@/components/ui/input';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import { fetchStock, stockKeys } from '../services/stock';

export function StockFeature() {
  const t = useTranslations();
  const [q, setQ] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState<QuantStatus | ''>('');

  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });

  const listQ = {
    page: 1,
    per_page: 200,
    q: q || undefined,
    warehouse_id: warehouseId || undefined,
    status: status || undefined,
  };

  const list = useQuery({
    queryKey: stockKeys.list(listQ),
    queryFn: () => fetchStock(listQ),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];

  return (
    <>
      <PageHeader title={t('nav.inventory_stock')} description={t('stock.description')} />

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="max-w-sm"
          type="search"
          placeholder={t('stock.searchPlaceholder')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          className="w-48"
          value={warehouseId}
          onChange={(e) => setWarehouseId(e.target.value)}
        >
          <option value="">{t('stock.allWarehouses')}</option>
          {(warehouses.data ?? []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </Select>
        <Select
          className="w-40"
          value={status}
          onChange={(e) => setStatus(e.target.value as QuantStatus | '')}
        >
          <option value="">{t('stock.allStatuses')}</option>
          {QUANT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`stock.statuses.${s}`)}
            </option>
          ))}
        </Select>
      </div>

      <DataTable<StockQuantDto>
        caption={t('stock.title')}
        rows={rows}
        loading={list.isPending}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        emptyTitle={t('stock.empty')}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'product',
            header: t('stock.product'),
            cell: (r) => (
              <div>
                <div className="font-medium">{r.product.name}</div>
                <div className="text-muted-foreground text-xs">
                  {r.product.code}
                  {r.product.barcode ? ` · ${r.product.barcode}` : ''}
                </div>
              </div>
            ),
          },
          {
            key: 'qty',
            header: t('stock.qty'),
            cell: (r) => (
              <span className="font-mono font-medium">
                {r.qty_base} {r.uom.code}
              </span>
            ),
          },
          {
            key: 'bin',
            header: t('stock.bin'),
            cell: (r) => (
              <div>
                <div>{r.location.code}</div>
                <div className="text-muted-foreground text-xs">
                  {r.location.warehouse?.code ?? '—'} · {r.location.type}
                </div>
              </div>
            ),
          },
          {
            key: 'lpn',
            header: t('stock.lpn'),
            cell: (r) => r.hu?.code ?? '—',
          },
          {
            key: 'batch',
            header: t('stock.batch'),
            cell: (r) => r.batch?.batch_no ?? '—',
          },
          {
            key: 'status',
            header: t('stock.status'),
            cell: (r) => t(`stock.statuses.${r.status}`),
          },
        ]}
      />
    </>
  );
}
