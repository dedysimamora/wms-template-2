'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DeliveryQueueDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { errorText } from '@/services/http';
import { confirmDeliveryApi, deliveryKeys, fetchDeliveryQueue } from '../services/deliveries';

export function DeliveriesFeature({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: deliveryKeys.list({ page: 1, per_page: 50 }),
    queryFn: () => fetchDeliveryQueue({ page: 1, per_page: 50 }),
    placeholderData: keepPreviousData,
  });

  const refresh = () => void qc.invalidateQueries({ queryKey: deliveryKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const confirm = useMutation({
    mutationFn: (id: string) => confirmDeliveryApi(id),
    onSuccess: () => {
      toast.success(t('deliveries.confirmed'));
      setExpanded(null);
      refresh();
    },
    onError: fail,
  });

  const items = queue.data?.data ?? [];

  const renderItem = (r: DeliveryQueueDto) => (
    <div key={r.id} className="rounded-lg border p-4">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left font-medium"
        onClick={() => setExpanded(expanded === r.id ? null : r.id)}
      >
        <span>
          {r.ref_no} · {r.warehouse.code}
        </span>
        <span className="text-muted-foreground text-sm">{r.lines.length} baris</span>
      </button>
      {expanded === r.id && (
        <div className="mt-3 space-y-3">
          {r.lines.map((l) => (
            <div key={l.id} className="flex flex-wrap gap-2 border-t pt-2 text-sm">
              <span>
                {l.product.code} — {l.qty} {l.uom.code}
              </span>
              <span className="text-muted-foreground">
                ← {l.from_location?.code ?? '—'}
              </span>
            </div>
          ))}
          {canEdit && (
            <Button
              type="button"
              onClick={() => confirm.mutate(r.id)}
              disabled={confirm.isPending}
            >
              {t('deliveries.confirm')}
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <PageHeader title={t('nav.outbound_deliveries')} description={t('deliveries.description')} />
      <div className="space-y-3">{items.map(renderItem)}</div>
      {items.length === 0 && (
        <p className="text-muted-foreground text-sm">{t('deliveries.empty')}</p>
      )}
    </>
  );
}
