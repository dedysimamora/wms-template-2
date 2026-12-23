'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TransferDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { AddLineForm } from '@/features/shared/add-line-form';
import { BinForm, DocumentLines, DocumentPage } from '@/features/shared/document-page';
import { DocumentAction } from '@/features/shared/operation-states';
import { errorText } from '@/services/http';
import {
  addTransferLineApi,
  confirmTransferApi,
  deleteTransferLineApi,
  fetchTransfer,
  setFromApi,
  setToApi,
  transferKeys,
} from '../services/transfers';

export function TransferDetail({ id, canEdit }: { id: string; canEdit: boolean }) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [unsaved, setUnsaved] = useState(0); // hasil scan yang belum masuk daftar
  const detail = useQuery({
    queryKey: transferKeys.detail(id),
    queryFn: () => fetchTransfer(id),
    refetchOnMount: 'always',
  });

  const refresh = () => void qc.invalidateQueries({ queryKey: transferKeys.all }); // daftar + detail
  const fail = (e: unknown) => toast.error(errorText(t, e));
  const saved = (message: string) => () => {
    toast.success(message);
    refresh();
  };

  const removeLine = useMutation({
    mutationFn: (lineId: string) => deleteTransferLineApi(id, lineId),
    onSuccess: refresh,
    onError: fail,
  });

  const setFrom = useMutation({
    mutationFn: ({ lineId, locationId }: { lineId: string; locationId: string }) =>
      setFromApi(id, lineId, { location_id: locationId }),
    onSuccess: saved(t('transfers.fromSaved')),
    onError: fail,
  });

  const setTo = useMutation({
    mutationFn: ({ lineId, locationId }: { lineId: string; locationId: string }) =>
      setToApi(id, lineId, { location_id: locationId }),
    onSuccess: saved(t('transfers.toSaved')),
    onError: fail,
  });

  const confirm = useMutation({
    mutationFn: () => confirmTransferApi(id),
    onSuccess: saved(t('transfers.confirmed')),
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
    if (ok) removeLine.mutate(l.id);
  };

  const confirmAsked = async (rec: TransferDto) => {
    const ok = await ask({
      title: t('transfers.askTitle', { ref: rec.ref_no }),
      description: t('transfers.askDesc', { n: rec.lines.length, warehouse: rec.warehouse.code }),
      confirmLabel: t('transfers.confirm'),
      cancelLabel: t('app.cancel'),
    });
    if (ok) confirm.mutate();
  };

  return (
    <DocumentPage
      query={detail}
      listPath="/internal/transfers"
      dates={(rec) => [
        { label: t('ops.createdAt'), at: rec.created_at },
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
              showTo
              onDelete={editable ? (l) => void removeLineAsked(rec, l) : undefined}
              deleting={removeLine.isPending}
              lineForm={(l) =>
                editable &&
                (!l.from_location || !l.to_location) && (
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {!l.from_location && (
                      <BinForm
                        warehouseId={rec.warehouse.id}
                        label={t('transfers.fromBin')}
                        placeholder={t('transfers.chooseFrom')}
                        saveLabel={t('transfers.setFrom')}
                        pending={setFrom.isPending}
                        onSave={(locationId) => setFrom.mutate({ lineId: l.id, locationId })}
                      />
                    )}
                    {!l.to_location && (
                      <BinForm
                        warehouseId={rec.warehouse.id}
                        label={t('transfers.toBin')}
                        placeholder={t('transfers.chooseTo')}
                        saveLabel={t('transfers.setTo')}
                        pending={setTo.isPending}
                        onSave={(locationId) => setTo.mutate({ lineId: l.id, locationId })}
                      />
                    )}
                  </div>
                )
              }
            />
            {editable && (
              <>
                <AddLineForm
                  onUnsaved={setUnsaved}
                  onAdd={async (line) => {
                    await addTransferLineApi(id, line);
                    refresh();
                  }}
                />
                <DocumentAction
                  label={t('transfers.confirm')}
                  blocked={
                    unsaved > 0
                      ? t('ops.unsavedLines', { n: unsaved })
                      : rec.lines.length === 0
                        ? t('ops.needLines')
                        : rec.lines.some((l) => !l.from_location || !l.to_location) &&
                          t('transfers.needBins')
                  }
                  pending={confirm.isPending}
                  onClick={() => void confirmAsked(rec)}
                />
              </>
            )}
          </>
        );
      }}
    </DocumentPage>
  );
}
