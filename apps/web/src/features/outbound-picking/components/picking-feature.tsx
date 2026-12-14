'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DeliveryDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable } from '@/components/blocks/data-table';
import { CodeText } from '@/components/blocks/page-header';
import { Qty } from '@/components/blocks/qty';
import { Button } from '@/components/ui/button';
import { AddLineForm } from '@/features/shared/add-line-form';
import { BinSelect } from '@/features/shared/bin-select';
import { OperationHeader } from '@/features/shared/operation-header';
import { NextStep } from '@/features/shared/next-step';
import {
  DetailPanel,
  DocumentAction,
  DocumentStatus,
  DocumentTitle,
  DraftOnlyNote,
  LineProduct,
  LineRoute,
} from '@/features/shared/operation-states';
import { useClampPage } from '@/lib/paging';
import { useUrlParam } from '@/lib/url-param';
import { errorText } from '@/services/http';
import {
  addDeliveryLineApi,
  allocateLineApi,
  createDeliveryApi,
  deleteDeliveryLineApi,
  fetchDeliveries,
  fetchDelivery,
  markReadyApi,
  pickingKeys,
} from '../services/picking';

const PER_PAGE = 50;

export function PickingFeature({
  canCreate,
  canEdit,
  canDeliver,
}: {
  canCreate: boolean;
  canEdit: boolean;
  /** Boleh membuka menu langkah berikutnya. */
  canDeliver: boolean;
}) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useUrlParam('doc');
  const [status, setStatus] = useUrlParam('status');
  const draftOnly = status === 'DRAFT'; // dibuka dari Beranda
  const [binByLine, setBinByLine] = useState<Record<string, string>>({});

  const query = { page, per_page: PER_PAGE, ...(draftOnly && { status: 'DRAFT' as const }) };
  const list = useQuery({
    queryKey: pickingKeys.list(query),
    queryFn: () => fetchDeliveries(query),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always', // status dokumen berubah dari halaman lain
  });

  const total = list.data?.meta?.total;
  useClampPage(page, setPage, PER_PAGE, total);

  const detail = useQuery({
    queryKey: selectedId ? pickingKeys.detail(selectedId) : ['noop'],
    queryFn: () => fetchDelivery(selectedId!),
    enabled: !!selectedId,
    refetchOnMount: 'always',
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: pickingKeys.all });
    if (selectedId) void qc.invalidateQueries({ queryKey: pickingKeys.detail(selectedId) });
  };
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const create = useMutation({
    mutationFn: (warehouse_id: string) => createDeliveryApi({ warehouse_id }),
    onSuccess: (r) => {
      toast.success(t('picking.created'));
      setSelectedId(r.id);
      setPage(1); // dokumen terbaru ada di halaman 1
      refresh();
    },
    onError: fail,
  });

  const removeLine = useMutation({
    mutationFn: ({ docId, lineId }: { docId: string; lineId: string }) =>
      deleteDeliveryLineApi(docId, lineId),
    onSuccess: refresh,
    onError: fail,
  });

  const allocate = useMutation({
    mutationFn: ({ lineId, locationId }: { lineId: string; locationId: string }) =>
      allocateLineApi(selectedId!, lineId, { location_id: locationId }),
    onSuccess: () => {
      toast.success(t('picking.allocated'));
      refresh();
    },
    onError: fail,
  });

  const ready = useMutation({
    mutationFn: () => markReadyApi(selectedId!),
    onSuccess: () => {
      toast.success(t('picking.ready'));
      refresh();
    },
    onError: fail,
  });

  const removeLineAsked = async (doc: DeliveryDto, l: DeliveryDto['lines'][number]) => {
    const ok = await ask({
      title: t('ops.confirmDeleteLine', { name: l.product.name }),
      description: t('ops.confirmDeleteLineDesc', { ref: doc.ref_no }),
      confirmLabel: t('ops.deleteLine'),
      cancelLabel: t('app.cancel'),
      variant: 'destructive',
    });
    if (ok) removeLine.mutate({ docId: doc.id, lineId: l.id });
  };

  const rows = list.data?.data ?? [];
  const allAllocated = (rec: DeliveryDto) =>
    rec.lines.length > 0 && rec.lines.every((l) => l.from_location);

  return (
    <>
      <OperationHeader
        title={t('nav.outbound_picking')}
        description={t('picking.description')}
        newLabel={t('picking.new')}
        canCreate={canCreate}
        onCreate={create.mutateAsync}
      />
      {draftOnly && (
        <DraftOnlyNote
          onClear={() => {
            setStatus(null);
            setPage(1);
          }}
        />
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <DataTable<DeliveryDto>
          caption={t('picking.title')}
          rows={rows}
          loading={list.isPending}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          emptyTitle={t(draftOnly ? 'ops.emptyDraft' : 'picking.empty')}
          rowKey={(r) => r.id}
          page={page}
          perPage={PER_PAGE}
          total={total}
          onPage={setPage}
          columns={[
            {
              key: 'ref_no',
              header: t('picking.refNo'),
              cell: (r) => <CodeText>{r.ref_no}</CodeText>,
            },
            {
              key: 'status',
              header: t('app.status'),
              cell: (r) => <DocumentStatus status={r.status} />,
            },
            {
              key: 'warehouse',
              header: t('picking.warehouse'),
              cell: (r) => <CodeText>{r.warehouse.code}</CodeText>,
              // Di tabel sempit gudang dibaca di panel detail, supaya tombol Buka tetap terlihat.
              className: 'hidden @md:table-cell',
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
                  {t('picking.open')}
                </Button>
              ),
            },
          ]}
        />
        <DetailPanel query={detail} selected={!!selectedId} hint={t('picking.selectHint')}>
          {(rec) => (
            <>
              <DocumentTitle doc={rec} />
              <ul className="mt-3 space-y-3 text-sm">
                {rec.lines.map((l) => (
                  <li key={l.id} className="space-y-2 border-b pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <LineProduct product={l.product} hu={l.hu} />
                      <div className="ml-auto text-right">
                        <Qty value={l.qty} unit={l.uom.code} />
                        {l.from_location && (
                          <div>
                            <LineRoute from={l.from_location} />
                          </div>
                        )}
                      </div>
                      {canEdit && rec.status === 'DRAFT' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={removeLine.isPending}
                          onClick={() => void removeLineAsked(rec, l)}
                        >
                          {t('app.delete')}
                        </Button>
                      )}
                    </div>
                    {canEdit && rec.status === 'DRAFT' && !l.from_location && (
                      <div className="flex flex-wrap items-end gap-2">
                        <BinSelect
                          warehouseId={rec.warehouse.id}
                          label={t('picking.bin')}
                          placeholder={t('picking.chooseBin')}
                          value={binByLine[l.id] ?? ''}
                          onChange={(id) => setBinByLine((s) => ({ ...s, [l.id]: id }))}
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!binByLine[l.id] || allocate.isPending}
                          onClick={() =>
                            allocate.mutate({
                              lineId: l.id,
                              locationId: binByLine[l.id]!,
                            })
                          }
                        >
                          {t('picking.allocate')}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {canEdit && rec.status === 'DRAFT' && (
                <>
                  <AddLineForm
                    key={rec.id}
                    onAdd={async (line) => {
                      await addDeliveryLineApi(rec.id, line);
                      refresh();
                    }}
                  />
                  <DocumentAction
                    label={t('picking.markReady')}
                    blocked={
                      rec.lines.length === 0
                        ? t('ops.needLines')
                        : !allAllocated(rec) && t('picking.needBins')
                    }
                    pending={ready.isPending}
                    onClick={() => ready.mutate()}
                  />
                </>
              )}
              {rec.status === 'READY' && (
                <NextStep
                  hint={t('picking.goDeliveries')}
                  label={t('picking.openDeliveries')}
                  href={`/outbound/deliveries?ref=${encodeURIComponent(rec.ref_no)}`}
                  allowed={canDeliver}
                />
              )}
            </>
          )}
        </DetailPanel>
      </div>
    </>
  );
}
