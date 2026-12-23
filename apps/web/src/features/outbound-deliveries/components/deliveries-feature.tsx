'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DeliveryQueueDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { CodeText, PageHeader } from '@/components/blocks/page-header';
import { Qty } from '@/components/blocks/qty';
import { Button } from '@/components/ui/button';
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
import { confirmDeliveryApi, deliveryKeys, fetchDeliveryQueue } from '../services/deliveries';

const PER_PAGE = 50;

export function DeliveriesFeature({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [openRef, setOpenRef] = useUrlParam('ref');

  const query = { page, per_page: PER_PAGE };
  const queue = useQuery({
    queryKey: deliveryKeys.list(query),
    queryFn: () => fetchDeliveryQueue(query),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always', // antrean berubah dari halaman lain
  });
  const byRef = { q: openRef ?? '', page: 1, per_page: PER_PAGE };
  const { pinned, missing } = useQueueRef(openRef, queue, {
    queryKey: deliveryKeys.list(byRef),
    queryFn: () => fetchDeliveryQueue(byRef),
  });

  useClampPage(page, setPage, PER_PAGE, queue.data?.meta?.total);

  const refresh = () => void qc.invalidateQueries({ queryKey: deliveryKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const confirm = useMutation({
    mutationFn: (id: string) => confirmDeliveryApi(id),
    onSuccess: () => {
      toast.success(t('deliveries.confirmed'));
      setOpenRef(null);
      refresh();
    },
    onError: fail,
  });

  const confirmAsked = async (r: DeliveryQueueDto) => {
    const ok = await ask({
      title: t('deliveries.askTitle', { ref: r.ref_no }),
      description: t('deliveries.askDesc', { n: r.lines.length, warehouse: r.warehouse.code }),
      confirmLabel: t('deliveries.confirm'),
      cancelLabel: t('app.cancel'),
    });
    if (ok) confirm.mutate(r.id);
  };

  const renderItem = (r: DeliveryQueueDto) => (
    <QueueItem
      key={r.id}
      doc={r}
      open={openRef === r.ref_no}
      onToggle={() => setOpenRef(openRef === r.ref_no ? null : r.ref_no)}
    >
      <div className="divide-y divide-border border-t border-border">
        {r.lines.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm">
            <LineProduct product={l.product} hu={l.hu} />
            <Qty className="ml-auto" value={l.qty} unit={l.uom.code} />
            <LineRoute from={l.from_location} />
          </div>
        ))}
      </div>
      {canEdit && (
        <DocumentAction
          label={t('deliveries.confirm')}
          pending={confirm.isPending}
          onClick={() => void confirmAsked(r)}
        />
      )}
    </QueueItem>
  );

  return (
    <>
      <PageHeader title={t('nav.outbound_deliveries')} description={t('deliveries.description')} />
      <QueueList
        query={queue}
        emptyTitle={t('deliveries.empty')}
        page={page}
        perPage={PER_PAGE}
        onPage={setPage}
        pinned={pinned}
        missingRef={missing ? openRef : null}
      >
        {renderItem}
      </QueueList>
    </>
  );
}
