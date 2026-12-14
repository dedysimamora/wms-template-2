'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReceiptDto } from '@wms/contracts';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { DataTable } from '@/components/blocks/data-table';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { fetchProducts } from '@/features/master-products/services/products';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import { errorText } from '@/services/http';
import {
  addReceiptLineApi,
  createReceiptApi,
  deleteReceiptLineApi,
  fetchReceipt,
  fetchReceipts,
  receiptKeys,
  submitReceiptApi,
} from '../services/receipts';

export function ReceiptsFeature({ canCreate, canEdit }: { canCreate: boolean; canEdit: boolean }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newWh, setNewWh] = useState('');
  const [barcode, setBarcode] = useState('');
  const [qty, setQty] = useState('1');

  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });

  const list = useQuery({
    queryKey: receiptKeys.list({ page: 1, per_page: 50 }),
    queryFn: () => fetchReceipts({ page: 1, per_page: 50 }),
    placeholderData: keepPreviousData,
  });

  const detail = useQuery({
    queryKey: selectedId ? receiptKeys.detail(selectedId) : ['noop'],
    queryFn: () => fetchReceipt(selectedId!),
    enabled: !!selectedId,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: receiptKeys.all });
    if (selectedId) void qc.invalidateQueries({ queryKey: receiptKeys.detail(selectedId) });
  };
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const create = useMutation({
    mutationFn: () => createReceiptApi({ warehouse_id: newWh || warehouses.data?.[0]?.id || '' }),
    onSuccess: (r) => {
      toast.success(t('receipts.created'));
      setSelectedId(r.id);
      refresh();
    },
    onError: fail,
  });

  const addLine = useMutation({
    mutationFn: async () => {
      if (!selectedId) throw new Error('pilih receipt');
      const hits = await fetchProducts({ q: barcode.trim(), page: 1, per_page: 5 });
      const prod = hits.data?.find((p) => p.barcode === barcode.trim()) ?? hits.data?.[0];
      if (!prod) throw new Error(t('receipts.productNotFound'));
      return addReceiptLineApi(selectedId, {
        product_id: prod.id,
        qty: Number(qty),
      });
    },
    onSuccess: () => {
      toast.success(t('receipts.lineAdded'));
      setBarcode('');
      refresh();
    },
    onError: fail,
  });

  const removeLine = useMutation({
    mutationFn: ({ lineId }: { lineId: string }) => deleteReceiptLineApi(selectedId!, lineId),
    onSuccess: refresh,
    onError: fail,
  });

  const submit = useMutation({
    mutationFn: () => submitReceiptApi(selectedId!),
    onSuccess: () => {
      toast.success(t('receipts.submitted'));
      refresh();
    },
    onError: fail,
  });

  const rows = list.data?.data ?? [];
  const rec = detail.data;

  return (
    <>
      <PageHeader title={t('nav.inbound_receipts')} description={t('receipts.description')} />
      {canCreate && (
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <Select
            className="w-56"
            aria-label={t('receipts.warehouse')}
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
            {t('receipts.new')}
          </Button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <DataTable<ReceiptDto>
          caption={t('receipts.title')}
          rows={rows}
          loading={list.isPending}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          emptyTitle={t('receipts.empty')}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ref_no', header: t('receipts.refNo'), cell: (r) => r.ref_no },
            { key: 'status', header: t('app.status'), cell: (r) => r.status },
            {
              key: 'warehouse',
              header: t('receipts.warehouse'),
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
                  {t('receipts.open')}
                </Button>
              ),
            },
          ]}
        />
        <div className="rounded-lg border p-4">
          {!rec ? (
            <p className="text-muted-foreground text-sm">{t('receipts.selectHint')}</p>
          ) : (
            <>
              <h2 className="font-semibold">
                {rec.ref_no} · {rec.status}
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {rec.lines.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 border-b pb-2">
                    <span>
                      {l.product.code} — {l.qty} {l.uom.code}
                      {l.hu ? ` · ${l.hu.code}` : ''}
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
                  </li>
                ))}
              </ul>
              {canEdit && rec.status === 'DRAFT' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Input
                    placeholder={t('receipts.barcode')}
                    className="max-w-[10rem]"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                  />
                  <Input
                    placeholder={t('receipts.qty')}
                    className="max-w-[5rem]"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                  <Button
                    type="button"
                    onClick={() => addLine.mutate()}
                    disabled={addLine.isPending}
                  >
                    {t('receipts.addLine')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => submit.mutate()}
                    disabled={submit.isPending || rec.lines.length === 0}
                  >
                    {t('receipts.submit')}
                  </Button>
                </div>
              )}
              {rec.status === 'IN_PROGRESS' && (
                <p className="text-muted-foreground mt-4 text-sm">{t('receipts.goPutaway')}</p>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
