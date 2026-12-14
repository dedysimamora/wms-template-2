'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TransferDto } from '@wms/contracts';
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

const PER_PAGE = 50;

export function TransfersFeature({ canCreate, canEdit }: { canCreate: boolean; canEdit: boolean }) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useUrlParam('doc');
  const [status, setStatus] = useUrlParam('status');
  const draftOnly = status === 'DRAFT'; // dibuka dari Beranda
  const [fromByLine, setFromByLine] = useState<Record<string, string>>({});
  const [toByLine, setToByLine] = useState<Record<string, string>>({});

  const query = { page, per_page: PER_PAGE, ...(draftOnly && { status: 'DRAFT' as const }) };
  const list = useQuery({
    queryKey: transferKeys.list(query),
    queryFn: () => fetchTransfers(query),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always', // status dokumen berubah dari halaman lain
  });

  const total = list.data?.meta?.total;
  useClampPage(page, setPage, PER_PAGE, total);

  const detail = useQuery({
    queryKey: selectedId ? transferKeys.detail(selectedId) : ['noop'],
    queryFn: () => fetchTransfer(selectedId!),
    enabled: !!selectedId,
    refetchOnMount: 'always',
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: transferKeys.all });
    if (selectedId) void qc.invalidateQueries({ queryKey: transferKeys.detail(selectedId) });
  };
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const create = useMutation({
    mutationFn: (warehouse_id: string) => createTransferApi({ warehouse_id }),
    onSuccess: (r) => {
      toast.success(t('transfers.created'));
      setSelectedId(r.id);
      setPage(1); // dokumen terbaru ada di halaman 1
      refresh();
    },
    onError: fail,
  });

  const removeLine = useMutation({
    mutationFn: ({ docId, lineId }: { docId: string; lineId: string }) =>
      deleteTransferLineApi(docId, lineId),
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
    mutationFn: (id: string) => confirmTransferApi(id),
    onSuccess: () => {
      toast.success(t('transfers.confirmed'));
      refresh();
    },
    onError: fail,
  });

  const removeLineAsked = async (doc: TransferDto, l: TransferDto['lines'][number]) => {
    const ok = await ask({
      title: t('ops.confirmDeleteLine', { name: l.product.name }),
      description: t('ops.confirmDeleteLineDesc', { ref: doc.ref_no }),
      confirmLabel: t('ops.deleteLine'),
      cancelLabel: t('app.cancel'),
      variant: 'destructive',
    });
    if (ok) removeLine.mutate({ docId: doc.id, lineId: l.id });
  };

  const confirmAsked = async (rec: TransferDto) => {
    const ok = await ask({
      title: t('transfers.askTitle', { ref: rec.ref_no }),
      description: t('transfers.askDesc', { n: rec.lines.length, warehouse: rec.warehouse.code }),
      confirmLabel: t('transfers.confirm'),
      cancelLabel: t('app.cancel'),
    });
    if (ok) confirm.mutate(rec.id);
  };

  const rows = list.data?.data ?? [];
  const ready = (rec: TransferDto) =>
    rec.lines.length > 0 && rec.lines.every((l) => l.from_location && l.to_location);

  return (
    <>
      <OperationHeader
        title={t('nav.internal_transfers')}
        description={t('transfers.description')}
        newLabel={t('transfers.new')}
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
        <DataTable<TransferDto>
          caption={t('transfers.title')}
          rows={rows}
          loading={list.isPending}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          emptyTitle={t(draftOnly ? 'ops.emptyDraft' : 'transfers.empty')}
          rowKey={(r) => r.id}
          page={page}
          perPage={PER_PAGE}
          total={total}
          onPage={setPage}
          columns={[
            {
              key: 'ref_no',
              header: t('transfers.refNo'),
              cell: (r) => <CodeText>{r.ref_no}</CodeText>,
            },
            {
              key: 'status',
              header: t('app.status'),
              cell: (r) => <DocumentStatus status={r.status} />,
            },
            {
              key: 'warehouse',
              header: t('transfers.warehouse'),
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
                  {t('transfers.open')}
                </Button>
              ),
            },
          ]}
        />
        <DetailPanel query={detail} selected={!!selectedId} hint={t('transfers.selectHint')}>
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
                        {(l.from_location || l.to_location) && (
                          <div>
                            <LineRoute from={l.from_location} to={l.to_location} />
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
                    {canEdit && rec.status === 'DRAFT' && (
                      <div className="flex flex-wrap items-end gap-2">
                        {!l.from_location && (
                          <>
                            <BinSelect
                              warehouseId={rec.warehouse.id}
                              label={t('transfers.fromBin')}
                              placeholder={t('transfers.chooseFrom')}
                              value={fromByLine[l.id] ?? ''}
                              onChange={(id) => setFromByLine((s) => ({ ...s, [l.id]: id }))}
                            />
                            <Button
                              type="button"
                              variant="secondary"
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
                            <BinSelect
                              warehouseId={rec.warehouse.id}
                              label={t('transfers.toBin')}
                              placeholder={t('transfers.chooseTo')}
                              value={toByLine[l.id] ?? ''}
                              onChange={(id) => setToByLine((s) => ({ ...s, [l.id]: id }))}
                            />
                            <Button
                              type="button"
                              variant="secondary"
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
                <>
                  <AddLineForm
                    key={rec.id}
                    onAdd={async (line) => {
                      await addTransferLineApi(rec.id, line);
                      refresh();
                    }}
                  />
                  <DocumentAction
                    label={t('transfers.confirm')}
                    blocked={
                      rec.lines.length === 0
                        ? t('ops.needLines')
                        : !ready(rec) && t('transfers.needBins')
                    }
                    pending={confirm.isPending}
                    onClick={() => void confirmAsked(rec)}
                  />
                </>
              )}
            </>
          )}
        </DetailPanel>
      </div>
    </>
  );
}
