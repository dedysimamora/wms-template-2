'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TransferDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { toast } from 'sonner';
import { DataTable } from '@/components/blocks/data-table';
import { CodeText } from '@/components/blocks/page-header';
import { buttonVariants } from '@/components/ui/button';
import { OperationHeader } from '@/features/shared/operation-header';
import { DocumentStatus, DraftOnlyNote } from '@/features/shared/operation-states';
import { useClampUrlPage, useDocumentList } from '@/features/shared/use-document-list';
import { formatDateTime } from '@/lib/format/date';
import { errorText } from '@/services/http';
import { createTransferApi, fetchTransfers, transferKeys } from '../services/transfers';

const PER_PAGE = 50;

/** Daftar dokumen; isinya dibuka di halaman sendiri (`/internal/transfers/[id]`). */
export function TransfersFeature({ canCreate }: { canCreate: boolean }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const nav = useDocumentList('/internal/transfers');
  const { page, draftOnly } = nav;

  const query = { page, per_page: PER_PAGE, ...(draftOnly && { status: 'DRAFT' as const }) };
  const list = useQuery({
    queryKey: transferKeys.list(query),
    queryFn: () => fetchTransfers(query),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always', // status dokumen berubah dari halaman lain
  });
  const total = list.data?.meta?.total;
  // Data sementara dari filter/halaman sebelumnya tidak boleh menentukan halaman terakhir.
  useClampUrlPage(page, nav.fixPage, PER_PAGE, list.isPlaceholderData ? undefined : total);

  const create = useMutation({
    mutationFn: (warehouse_id: string) => createTransferApi({ warehouse_id }),
    onSuccess: (r) => {
      toast.success(t('transfers.created'));
      void qc.invalidateQueries({ queryKey: transferKeys.all });
      nav.openNew(r.id);
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <>
      <OperationHeader
        title={t('nav.internal_transfers')}
        description={t('transfers.description')}
        newLabel={t('transfers.new')}
        canCreate={canCreate}
        onCreate={create.mutateAsync}
      />
      {draftOnly && <DraftOnlyNote onClear={nav.showAll} />}
      <DataTable<TransferDto>
        caption={t('transfers.title')}
        rows={list.data?.data}
        loading={list.isPending}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        emptyTitle={t(draftOnly ? 'ops.emptyDraft' : 'transfers.empty')}
        rowKey={(r) => r.id}
        page={page}
        perPage={PER_PAGE}
        total={total}
        onPage={nav.setPage}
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
            // Di tabel sempit gudang dibaca di halaman detail, supaya tombol Buka tetap terlihat.
            className: 'hidden @md:table-cell',
          },
          {
            key: 'created_at',
            header: t('ops.createdAt'),
            cell: (r) => formatDateTime(r.created_at),
            className: 'hidden @xl:table-cell',
          },
          {
            key: 'open',
            header: <span className="sr-only">{t('app.actions')}</span>,
            cell: (r) => (
              <Link
                href={nav.detailHref(r.id)}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('transfers.open')}
              </Link>
            ),
            className: 'w-px text-right',
          },
        ]}
      />
    </>
  );
}
