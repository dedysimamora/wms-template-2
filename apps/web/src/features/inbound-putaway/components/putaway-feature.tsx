'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PutawayReceiptDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { CodeText, PageHeader } from '@/components/blocks/page-header';
import { Qty } from '@/components/blocks/qty';
import { Button } from '@/components/ui/button';
import { BinSelect } from '@/features/shared/bin-select';
import {
  DocumentAction,
  QueueItem,
  LineProduct,
  LineRoute,
  QueueList,
} from '@/features/shared/operation-states';
import { useQueueRef } from '@/features/shared/use-queue-ref';
import { useClampPage } from '@/lib/paging';
import { useUrlParam } from '@/lib/url-param';
import { errorText } from '@/services/http';
import {
  confirmReceiptApi,
  fetchPutawayQueue,
  putawayLineApi,
  putawayKeys,
} from '../services/putaway';

const PER_PAGE = 50;

export function PutawayFeature({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [openRef, setOpenRef] = useUrlParam('ref');
  const [binByLine, setBinByLine] = useState<Record<string, string>>({});

  const query = { page, per_page: PER_PAGE };
  const queue = useQuery({
    queryKey: putawayKeys.list(query),
    queryFn: () => fetchPutawayQueue(query),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always', // antrean berubah dari halaman lain
  });
  const byRef = { q: openRef ?? '', page: 1, per_page: PER_PAGE };
  const { pinned, missing } = useQueueRef(openRef, queue, {
    queryKey: putawayKeys.list(byRef),
    queryFn: () => fetchPutawayQueue(byRef),
  });

  useClampPage(page, setPage, PER_PAGE, queue.data?.meta?.total);

  const refresh = () => void qc.invalidateQueries({ queryKey: putawayKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const putaway = useMutation({
    mutationFn: ({
      receiptId,
      lineId,
      locationId,
    }: {
      receiptId: string;
      lineId: string;
      locationId: string;
    }) => putawayLineApi(receiptId, lineId, locationId),
    onSuccess: () => {
      toast.success(t('putaway.saved'));
      refresh();
    },
    onError: fail,
  });

  const confirm = useMutation({
    mutationFn: (id: string) => confirmReceiptApi(id),
    onSuccess: () => {
      toast.success(t('putaway.confirmed'));
      setOpenRef(null);
      refresh();
    },
    onError: fail,
  });

  const confirmAsked = async (r: PutawayReceiptDto) => {
    const ok = await ask({
      title: t('putaway.askTitle', { ref: r.ref_no }),
      description: t('putaway.askDesc', { n: r.lines.length, warehouse: r.warehouse.code }),
      confirmLabel: t('putaway.confirmReceipt'),
      cancelLabel: t('app.cancel'),
    });
    if (ok) confirm.mutate(r.id);
  };

  const renderReceipt = (r: PutawayReceiptDto) => {
    const allBins = r.lines.every((l) => l.to_location);
    return (
      <QueueItem
        key={r.id}
        doc={r}
        open={openRef === r.ref_no}
        onToggle={() => setOpenRef(openRef === r.ref_no ? null : r.ref_no)}
      >
        <div className="divide-y divide-border border-t border-border">
          {r.lines.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm">
              <div className="min-w-[12rem]">
                <LineProduct product={l.product} hu={l.hu} />
              </div>
              <Qty className="min-w-28 text-right" value={l.qty} unit={l.uom.code} />
              {canEdit && !l.to_location && (
                <BinSelect
                  warehouseId={r.warehouse.id}
                  label={t('putaway.bin')}
                  placeholder={t('putaway.chooseBin')}
                  value={binByLine[l.id] ?? ''}
                  onChange={(id) => setBinByLine((s) => ({ ...s, [l.id]: id }))}
                />
              )}
              {l.to_location ? (
                <LineRoute to={l.to_location} />
              ) : (
                canEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!binByLine[l.id] || putaway.isPending}
                    onClick={() =>
                      putaway.mutate({
                        receiptId: r.id,
                        lineId: l.id,
                        locationId: binByLine[l.id]!,
                      })
                    }
                  >
                    {t('putaway.assign')}
                  </Button>
                )
              )}
            </div>
          ))}
        </div>
        {canEdit && allBins && (
          <DocumentAction
            label={t('putaway.confirmReceipt')}
            pending={confirm.isPending}
            onClick={() => void confirmAsked(r)}
          />
        )}
      </QueueItem>
    );
  };

  return (
    <>
      <PageHeader title={t('nav.inbound_putaway')} description={t('putaway.description')} />
      <QueueList
        query={queue}
        emptyTitle={t('putaway.empty')}
        page={page}
        perPage={PER_PAGE}
        onPage={setPage}
        pinned={pinned}
        missingRef={missing ? openRef : null}
      >
        {renderReceipt}
      </QueueList>
    </>
  );
}
