'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TransferDto } from '@wms/contracts';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { DataTable } from '@/components/blocks/data-table';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { fetchLocations } from '@/features/master-locations/services/locations';
import { fetchProducts } from '@/features/master-products/services/products';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import { errorText } from '@/services/http';
import {
  addTransferLineApi,
  confirmTransferApi,
  createTransferApi,
  deleteTransferLineApi,
  fetchTransfer,
  fetchTransfers,
  setFromApi,
  setToApi,
  transferKeys,
} from '../services/transfers';

export function TransfersFeature({ canCreate, canEdit }: { canCreate: boolean; canEdit: boolean }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newWh, setNewWh] = useState('');
  const [barcode, setBarcode] = useState('');
  const [qty, setQty] = useState('1');
  const [fromByLine, setFromByLine] = useState<Record<string, string>>({});
  const [toByLine, setToByLine] = useState<Record<string, string>>({});

  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });

  const bins = useQuery({
    queryKey: ['master-locations', 'stock'],
    queryFn: () => fetchLocations({ page: 1, per_page: 200, type: 'STOCK', is_usable: true }),
  });

  const list = useQuery({
    queryKey: transferKeys.list({ page: 1, per_page: 50 }),
    queryFn: () => fetchTransfers({ page: 1, per_page: 50 }),
    placeholderData: keepPreviousData,
  });

  const detail = useQuery({
    queryKey: selectedId ? transferKeys.detail(selectedId) : ['noop'],
    queryFn: () => fetchTransfer(selectedId!),
    enabled: !!selectedId,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: transferKeys.all });
    if (selectedId) void qc.invalidateQueries({ queryKey: transferKeys.detail(selectedId) });
  };
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const create = useMutation({
    mutationFn: () => createTransferApi({ warehouse_id: newWh || warehouses.data?.[0]?.id || '' }),
    onSuccess: (r) => {
      toast.success(t('transfers.created'));
      setSelectedId(r.id);
      refresh();
    },
    onError: fail,
  });

  const addLine = useMutation({
    mutationFn: async () => {
      if (!selectedId) throw new Error('pilih transfer');
      const hits = await fetchProducts({ q: barcode.trim(), page: 1, per_page: 5 });
      const prod = hits.data?.find((p) => p.barcode === barcode.trim()) ?? hits.data?.[0];
      if (!prod) throw new Error(t('transfers.productNotFound'));
      return addTransferLineApi(selectedId, {
        product_id: prod.id,
        qty: Number(qty),
      });
    },
    onSuccess: () => {
      toast.success(t('transfers.lineAdded'));
      setBarcode('');
      refresh();
    },
    onError: fail,
  });

  const removeLine = useMutation({
    mutationFn: ({ lineId }: { lineId: string }) => deleteTransferLineApi(selectedId!, lineId),
    onSuccess: refresh,
    onError: fail,
  });

  const setFrom = useMutation({
    mutationFn: ({ lineId, locationId }: { lineId: string; locationId: string }) =>
      setFromApi(selectedId!, lineId, { location_id: locationId }),
    onSuccess: () => {
      toast.success(t('transfers.fromSaved'));
      refresh();
    },
    onError: fail,
  });

  const setTo = useMutation({
    mutationFn: ({ lineId, locationId }: { lineId: string; locationId: string }) =>
      setToApi(selectedId!, lineId, { location_id: locationId }),
    onSuccess: () => {
      toast.success(t('transfers.toSaved'));
      refresh();
    },
    onError: fail,
  });

  const confirm = useMutation({
    mutationFn: () => confirmTransferApi(selectedId!),
    onSuccess: () => {
      toast.success(t('transfers.confirmed'));
      refresh();
    },
    onError: fail,
  });

  const rows = list.data?.data ?? [];
  const rec = detail.data;
  const stockBins = bins.data?.data ?? [];
  const ready =
    !!rec && rec.lines.length > 0 && rec.lines.every((l) => l.from_location && l.to_location);

  return (
    <>
      <PageHeader title={t('nav.internal_transfers')} description={t('transfers.description')} />
      {canCreate && (
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <Select
            className="w-56"
            aria-label={t('transfers.warehouse')}
            value={newWh}
            onChange={(e) => setNewWh(e.target.value)}
          >
            <option value="">{t('app.all')}</option>
            {warehouses.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </Select>
          <Button type="button" onClick={() => create.mutate()} disabled={create.isPending}>
            <Plus className="mr-1 size-4" />
            {t('transfers.new')}
          </Button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <DataTable<TransferDto>
          caption={t('transfers.title')}
          rows={rows}
          loading={list.isPending}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          emptyTitle={t('transfers.empty')}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ref_no', header: t('transfers.refNo'), cell: (r) => r.ref_no },
            { key: 'status', header: t('app.status'), cell: (r) => r.status },
            {
              key: 'warehouse',
              header: t('transfers.warehouse'),
              cell: (r) => r.warehouse.code,
            },
            {
              key: 'open',
              header: '',
              cell: (r) => (
                <Button
                  type="button"
                  size="sm"
                  variant={selectedId === r.id ? 'secondary' : 'ghost'}
                  onClick={() => setSelectedId(r.id)}
                >
                  {t('transfers.open')}
                </Button>
              ),
            },
          ]}
        />
        <div className="rounded-lg border p-4">
          {!rec ? (
            <p className="text-muted-foreground text-sm">{t('transfers.selectHint')}</p>
          ) : (
            <>
              <h2 className="font-semibold">
                {rec.ref_no} · {rec.status}
              </h2>
              <ul className="mt-3 space-y-3 text-sm">
                {rec.lines.map((l) => (
                  <li key={l.id} className="space-y-2 border-b pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {l.product.code} — {l.qty} {l.uom.code}
                        {l.from_location || l.to_location
                          ? ` · ${l.from_location?.code ?? '?'} → ${l.to_location?.code ?? '?'}`
                          : ''}
                      </span>
                      {canEdit && rec.status === 'DRAFT' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeLine.mutate({ lineId: l.id })}
                        >
                          {t('app.delete')}
                        </Button>
                      )}
                    </div>
                    {canEdit && rec.status === 'DRAFT' && (
                      <div className="flex flex-wrap items-end gap-2">
                        {!l.from_location && (
                          <>
                            <Select
                              className="w-36"
                              aria-label={t('transfers.fromBin')}
                              value={fromByLine[l.id] ?? ''}
                              onChange={(e) =>
                                setFromByLine((s) => ({ ...s, [l.id]: e.target.value }))
                              }
                            >
                              <option value="">{t('transfers.chooseFrom')}</option>
                              {stockBins
                                .filter((b) => b.warehouse?.id === rec.warehouse.id)
                                .map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.code}
                                  </option>
                                ))}
                            </Select>
                            <Button
                              type="button"
                              size="sm"
                              disabled={!fromByLine[l.id] || setFrom.isPending}
                              onClick={() =>
                                setFrom.mutate({
                                  lineId: l.id,
                                  locationId: fromByLine[l.id]!,
                                })
                              }
                            >
                              {t('transfers.setFrom')}
                            </Button>
                          </>
                        )}
                        {!l.to_location && (
                          <>
                            <Select
                              className="w-36"
                              aria-label={t('transfers.toBin')}
                              value={toByLine[l.id] ?? ''}
                              onChange={(e) =>
                                setToByLine((s) => ({ ...s, [l.id]: e.target.value }))
                              }
                            >
                              <option value="">{t('transfers.chooseTo')}</option>
                              {stockBins
                                .filter((b) => b.warehouse?.id === rec.warehouse.id)
                                .map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.code}
                                  </option>
                                ))}
                            </Select>
                            <Button
                              type="button"
                              size="sm"
                              disabled={!toByLine[l.id] || setTo.isPending}
                              onClick={() =>
                                setTo.mutate({
                                  lineId: l.id,
                                  locationId: toByLine[l.id]!,
                                })
                              }
                            >
                              {t('transfers.setTo')}
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {canEdit && rec.status === 'DRAFT' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Input
                    placeholder={t('transfers.barcode')}
                    className="max-w-[10rem]"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                  />
                  <Input
                    placeholder={t('transfers.qty')}
                    className="max-w-[5rem]"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                  <Button
                    type="button"
                    onClick={() => addLine.mutate()}
                    disabled={addLine.isPending}
                  >
                    {t('transfers.addLine')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => confirm.mutate()}
                    disabled={confirm.isPending || !ready}
                  >
                    {t('transfers.confirm')}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
