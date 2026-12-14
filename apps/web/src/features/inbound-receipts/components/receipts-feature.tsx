'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReceiptDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable } from '@/components/blocks/data-table';
import { CodeText } from '@/components/blocks/page-header';
import { Qty } from '@/components/blocks/qty';
import { Button } from '@/components/ui/button';
import { AddLineForm } from '@/features/shared/add-line-form';
import { OperationHeader } from '@/features/shared/operation-header';
import { NextStep } from '@/features/shared/next-step';
import {
  DetailPanel,
  DocumentAction,
  DocumentStatus,
  DocumentTitle,
  DraftOnlyNote,
  LineProduct,
} from '@/features/shared/operation-states';
import { useClampPage } from '@/lib/paging';
import { useUrlParam } from '@/lib/url-param';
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

const PER_PAGE = 50;

export function ReceiptsFeature({
  canCreate,
  canEdit,
  canPutaway,
}: {
  canCreate: boolean;
  canEdit: boolean;
  /** Boleh membuka menu langkah berikutnya. */
  canPutaway: boolean;
}) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useUrlParam('doc');
  const [status, setStatus] = useUrlParam('status');
  const draftOnly = status === 'DRAFT'; // dibuka dari Beranda

  const query = { page, per_page: PER_PAGE, ...(draftOnly && { status: 'DRAFT' as const }) };
  const list = useQuery({
    queryKey: receiptKeys.list(query),
    queryFn: () => fetchReceipts(query),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always', // status dokumen berubah dari halaman lain
  });

  const total = list.data?.meta?.total;
  useClampPage(page, setPage, PER_PAGE, total);

  const detail = useQuery({
    queryKey: selectedId ? receiptKeys.detail(selectedId) : ['noop'],
    queryFn: () => fetchReceipt(selectedId!),
    enabled: !!selectedId,
    refetchOnMount: 'always',
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: receiptKeys.all });
    if (selectedId) void qc.invalidateQueries({ queryKey: receiptKeys.detail(selectedId) });
  };
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const create = useMutation({
    mutationFn: (warehouse_id: string) => createReceiptApi({ warehouse_id }),
    onSuccess: (r) => {
      toast.success(t('receipts.created'));
      setSelectedId(r.id);
      setPage(1); // dokumen terbaru ada di halaman 1
      refresh();
    },
    onError: fail,
  });

  const removeLine = useMutation({
    mutationFn: ({ docId, lineId }: { docId: string; lineId: string }) =>
      deleteReceiptLineApi(docId, lineId),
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

  const removeLineAsked = async (doc: ReceiptDto, l: ReceiptDto['lines'][number]) => {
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

  return (
    <>
      <OperationHeader
        title={t('nav.inbound_receipts')}
        description={t('receipts.description')}
        newLabel={t('receipts.new')}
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
        <DataTable<ReceiptDto>
          caption={t('receipts.title')}
          rows={rows}
          loading={list.isPending}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          emptyTitle={t(draftOnly ? 'ops.emptyDraft' : 'receipts.empty')}
          rowKey={(r) => r.id}
          page={page}
          perPage={PER_PAGE}
          total={total}
          onPage={setPage}
          columns={[
            {
              key: 'ref_no',
              header: t('receipts.refNo'),
              cell: (r) => <CodeText>{r.ref_no}</CodeText>,
            },
            {
              key: 'status',
              header: t('app.status'),
              cell: (r) => <DocumentStatus status={r.status} />,
            },
            {
              key: 'warehouse',
              header: t('receipts.warehouse'),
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
                  {t('receipts.open')}
                </Button>
              ),
            },
          ]}
        />
        <DetailPanel query={detail} selected={!!selectedId} hint={t('receipts.selectHint')}>
          {(rec) => (
            <>
              <DocumentTitle doc={rec} />
              <ul className="mt-3 space-y-2 text-sm">
                {rec.lines.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 border-b pb-2">
                    <LineProduct product={l.product} hu={l.hu} />
                    <Qty className="ml-auto" value={l.qty} unit={l.uom.code} />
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
                  </li>
                ))}
              </ul>
              {canEdit && rec.status === 'DRAFT' && (
                <>
                  <AddLineForm
                    key={rec.id}
                    onAdd={async (line) => {
                      await addReceiptLineApi(rec.id, line);
                      refresh();
                    }}
                  />
                  <DocumentAction
                    label={t('receipts.submit')}
                    blocked={rec.lines.length === 0 && t('ops.needLines')}
                    pending={submit.isPending}
                    onClick={() => submit.mutate()}
                  />
                </>
              )}
              {rec.status === 'IN_PROGRESS' && (
                <NextStep
                  hint={t('receipts.goPutaway')}
                  label={t('receipts.openPutaway')}
                  href={`/inbound/putaway?ref=${encodeURIComponent(rec.ref_no)}`}
                  allowed={canPutaway}
                />
              )}
            </>
          )}
        </DetailPanel>
      </div>
    </>
  );
}
