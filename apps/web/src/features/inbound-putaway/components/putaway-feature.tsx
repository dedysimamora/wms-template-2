'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PutawayReceiptDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { fetchLocations } from '@/features/master-locations/services/locations';
import { errorText } from '@/services/http';
import {
  confirmReceiptApi,
  fetchPutawayQueue,
  putawayLineApi,
  putawayKeys,
} from '../services/putaway';

export function PutawayFeature({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [binByLine, setBinByLine] = useState<Record<string, string>>({});

  const queue = useQuery({
    queryKey: putawayKeys.list({ page: 1, per_page: 50 }),
    queryFn: () => fetchPutawayQueue({ page: 1, per_page: 50 }),
    placeholderData: keepPreviousData,
  });

  const bins = useQuery({
    queryKey: ['master-locations', 'stock'],
    queryFn: () =>
      fetchLocations({ page: 1, per_page: 200, type: 'STOCK', is_usable: true }),
  });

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
      setExpanded(null);
      refresh();
    },
    onError: fail,
  });

  const items = queue.data?.data ?? [];
  const stockBins = bins.data?.data ?? [];

  const renderReceipt = (r: PutawayReceiptDto) => {
    const allBins = r.lines.every((l) => l.to_location);
    return (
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
              <div key={l.id} className="flex flex-wrap items-end gap-2 border-t pt-2 text-sm">
                <span className="min-w-[12rem]">
                  {l.product.code} · {l.hu?.code ?? '—'}
                </span>
                {canEdit && !l.to_location && (
                  <Select
                    className="w-40"
                    aria-label={t('putaway.bin')}
                    value={binByLine[l.id] ?? ''}
                    onChange={(e) =>
                      setBinByLine((s) => ({ ...s, [l.id]: e.target.value }))
                    }
                  >
                    <option value="">{t('putaway.chooseBin')}</option>
                    {stockBins
                      .filter((b) => b.warehouse?.id === r.warehouse.id)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code}
                        </option>
                      ))}
                  </Select>
                )}
                {l.to_location ? (
                  <span className="text-muted-foreground">→ {l.to_location.code}</span>
                ) : (
                  canEdit && (
                    <Button
                      type="button"
                      size="sm"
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
            {canEdit && allBins && (
              <Button type="button" onClick={() => confirm.mutate(r.id)} disabled={confirm.isPending}>
                {t('putaway.confirmReceipt')}
              </Button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <PageHeader title={t('nav.inbound_putaway')} description={t('putaway.description')} />
      <div className="space-y-3">{items.map(renderReceipt)}</div>
      {items.length === 0 && (
        <p className="text-muted-foreground text-sm">{t('putaway.empty')}</p>
      )}
    </>
  );
}