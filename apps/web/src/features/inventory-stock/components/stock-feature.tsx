'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { QuantStatus, StockQuantDto } from '@wms/contracts';
import { QUANT_STATUSES } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DataTable, NarrowLine } from '@/components/blocks/data-table';
import { CodeText, PageHeader } from '@/components/blocks/page-header';
import { Qty } from '@/components/blocks/qty';
import { StatusBadge } from '@/components/blocks/status-badge';
import { Input, Select } from '@/components/ui/input';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import { useClampPage } from '@/lib/paging';
import { fetchStock, stockKeys } from '../services/stock';

const PER_PAGE = 50;

export function StockFeature() {
  const t = useTranslations();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState<QuantStatus | ''>('');

  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });

  const listQ = {
    page,
    per_page: PER_PAGE,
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
  const total = list.data?.meta?.total;
  useClampPage(page, setPage, PER_PAGE, total);
  const hasBatch = rows.some((r) => r.batch);

  return (
    <>
      <PageHeader
        title={t('nav.inventory_stock')}
        actions={
          <>
            <Input
              className="w-full sm:w-80"
              type="search"
              placeholder={t('stock.searchPlaceholder')}
              aria-label={t('app.search')}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
            <Select
              className="w-48 max-sm:w-auto max-sm:flex-1 max-sm:basis-36"
              aria-label={t('ops.warehouse')}
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t('stock.allWarehouses')}</option>
              {(warehouses.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </Select>
            <Select
              className="w-40 max-sm:w-auto max-sm:flex-1 max-sm:basis-36"
              aria-label={t('stock.status')}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as QuantStatus | '');
                setPage(1);
              }}
            >
              <option value="">{t('stock.allStatuses')}</option>
              {QUANT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}`)}
                </option>
              ))}
            </Select>
          </>
        }
      />

      <DataTable<StockQuantDto>
        caption={t('stock.title')}
        rows={rows}
        loading={list.isPending}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        emptyTitle={t(q || warehouseId || status ? 'stock.emptyFiltered' : 'stock.empty')}
        rowKey={(r) => r.id}
        page={page}
        perPage={PER_PAGE}
        total={total}
        onPage={setPage}
        // Di tabel sempit LPN pindah ke bawah bin dan status ke bawah qty, supaya qty selalu terlihat.
        columns={[
          {
            key: 'product',
            header: t('stock.product'),
            cell: (r) => (
              <div>
                <div className="font-medium">{r.product.name}</div>
                <div className="text-sm text-muted-foreground">
                  <CodeText>{r.product.code}</CodeText>
                  {r.product.barcode && (
                    <>
                      {' · '}
                      <CodeText>{r.product.barcode}</CodeText>
                    </>
                  )}
                </div>
              </div>
            ),
          },
          {
            key: 'bin',
            header: t('stock.bin'),
            cell: (r) => (
              <div>
                <CodeText>{r.location.code}</CodeText>
                {/* Hanya yang tidak terbaca dari filter: gudang, dan tipe bila bukan bin biasa. */}
                <div className="text-sm text-muted-foreground">
                  {!warehouseId && r.location.warehouse && (
                    <CodeText>{r.location.warehouse.code}</CodeText>
                  )}
                  {!warehouseId && r.location.warehouse && r.location.type !== 'STOCK' && ' · '}
                  {r.location.type !== 'STOCK' && t(`locations.types.${r.location.type}`)}
                </div>
                {r.hu && (
                  <NarrowLine>
                    <CodeText>{r.hu.code}</CodeText>
                  </NarrowLine>
                )}
              </div>
            ),
          },
          {
            key: 'lpn',
            header: t('stock.lpn'),
            cell: (r) => (r.hu ? <CodeText>{r.hu.code}</CodeText> : '—'),
            className: 'hidden @xl:table-cell',
          },
          ...(hasBatch
            ? [
                {
                  key: 'batch',
                  header: t('stock.batch'),
                  cell: (r: StockQuantDto) =>
                    r.batch ? <CodeText>{r.batch.batch_no}</CodeText> : '—',
                },
              ]
            : []),
          {
            key: 'qty',
            header: t('stock.qty'),
            cell: (r) => (
              <>
                <Qty value={r.qty_base} unit={r.uom.code} />
                <div className="@xl:hidden">
                  <StatusBadge status={r.status} label={t(`status.${r.status}`)} />
                </div>
              </>
            ),
            className: 'text-right @max-xl:pr-0',
          },
          {
            key: 'status',
            header: t('stock.status'),
            cell: (r) => <StatusBadge status={r.status} label={t(`status.${r.status}`)} />,
            className: 'hidden @xl:table-cell',
          },
        ]}
      />
    </>
  );
}
