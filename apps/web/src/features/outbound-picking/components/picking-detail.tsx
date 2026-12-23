'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DeliveryDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { AddLineForm } from '@/features/shared/add-line-form';
import { BinForm, DocumentLines, DocumentPage } from '@/features/shared/document-page';
import { NextStep } from '@/features/shared/next-step';
import { DocumentAction } from '@/features/shared/operation-states';
import { errorText } from '@/services/http';
import {
  addDeliveryLineApi,
  allocateLineApi,
  deleteDeliveryLineApi,
  fetchDelivery,
  markReadyApi,
  pickingKeys,
} from '../services/picking';

export function PickingDetail({
  id,
  canEdit,
  canDeliver,
}: {
  id: string;
  canEdit: boolean;
  /** Boleh membuka menu langkah berikutnya. */
  canDeliver: boolean;
}) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [unsaved, setUnsaved] = useState(0); // hasil scan yang belum masuk daftar
  const detail = useQuery({
    queryKey: pickingKeys.detail(id),
    queryFn: () => fetchDelivery(id),
    refetchOnMount: 'always',
  });

  const refresh = () => void qc.invalidateQueries({ queryKey: pickingKeys.all }); // daftar + detail
  const fail = (e: unknown) => toast.error(errorText(t, e));
  const saved = (message: string) => () => {
    toast.success(message);
    refresh();
  };

  const removeLine = useMutation({
    mutationFn: (lineId: string) => deleteDeliveryLineApi(id, lineId),
    onSuccess: refresh,
    onError: fail,
  });

  const allocate = useMutation({
    mutationFn: ({ lineId, locationId }: { lineId: string; locationId: string }) =>
      allocateLineApi(id, lineId, { location_id: locationId }),
    onSuccess: saved(t('picking.allocated')),
    onError: fail,
  });

  const ready = useMutation({
    mutationFn: () => markReadyApi(id),
    onSuccess: saved(t('picking.ready')),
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
    if (ok) removeLine.mutate(l.id);
  };

  return (
    <DocumentPage
      query={detail}
      listPath="/outbound/picking"
      partner={(rec) => ({ label: t('ops.customer'), value: rec.partner?.name })}
      dates={(rec) => [
        { label: t('ops.createdAt'), at: rec.created_at },
        { label: t('ops.readyAt'), at: rec.submitted_at },
        { label: t('ops.confirmedAt'), at: rec.confirmed_at },
      ]}
    >
      {(rec) => {
        const editable = canEdit && rec.status === 'DRAFT';
        return (
          <>
            <DocumentLines
              lines={rec.lines}
              showFrom
              onDelete={editable ? (l) => void removeLineAsked(rec, l) : undefined}
              deleting={removeLine.isPending}
              lineForm={(l) =>
                editable &&
                !l.from_location && (
                  <BinForm
                    warehouseId={rec.warehouse.id}
                    label={t('picking.bin')}
                    placeholder={t('picking.chooseBin')}
                    saveLabel={t('picking.allocate')}
                    pending={allocate.isPending}
                    onSave={(locationId) => allocate.mutate({ lineId: l.id, locationId })}
                  />
                )
              }
            />
            {editable && (
              <>
                <AddLineForm
                  onUnsaved={setUnsaved}
                  onAdd={async (line) => {
                    await addDeliveryLineApi(id, line);
                    refresh();
                  }}
                />
                <DocumentAction
                  label={t('picking.markReady')}
                  blocked={
                    unsaved > 0
                      ? t('ops.unsavedLines', { n: unsaved })
                      : rec.lines.length === 0
                        ? t('ops.needLines')
                        : rec.lines.some((l) => !l.from_location) && t('picking.needBins')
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
        );
      }}
    </DocumentPage>
  );
}
