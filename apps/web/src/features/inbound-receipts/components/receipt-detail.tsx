'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReceiptDto } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { AddLineForm } from '@/features/shared/add-line-form';
import { DocumentLines, DocumentPage } from '@/features/shared/document-page';
import { NextStep } from '@/features/shared/next-step';
import { DocumentAction } from '@/features/shared/operation-states';
import { errorText } from '@/services/http';
import {
  addReceiptLineApi,
  deleteReceiptLineApi,
  fetchReceipt,
  receiptKeys,
  submitReceiptApi,
} from '../services/receipts';

export function ReceiptDetail({
  id,
  canEdit,
  canPutaway,
}: {
  id: string;
  canEdit: boolean;
  /** Boleh membuka menu langkah berikutnya. */
  canPutaway: boolean;
}) {
  const t = useTranslations();
  const ask = useConfirm();
  const qc = useQueryClient();
  const [unsaved, setUnsaved] = useState(0); // hasil scan yang belum masuk daftar
  const detail = useQuery({
    queryKey: receiptKeys.detail(id),
    queryFn: () => fetchReceipt(id),
    refetchOnMount: 'always',
  });

  const refresh = () => void qc.invalidateQueries({ queryKey: receiptKeys.all }); // daftar + detail
  const fail = (e: unknown) => toast.error(errorText(t, e));
  const saved = (message: string) => () => {
    toast.success(message);
    refresh();
  };

  const removeLine = useMutation({
    mutationFn: (lineId: string) => deleteReceiptLineApi(id, lineId),
    onSuccess: refresh,
    onError: fail,
  });

  const submit = useMutation({
    mutationFn: () => submitReceiptApi(id),
    onSuccess: saved(t('receipts.submitted')),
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
    if (ok) removeLine.mutate(l.id);
  };

  return (
    <DocumentPage
      query={detail}
      listPath="/inbound/receipts"
      partner={(rec) => ({ label: t('ops.supplier'), value: rec.partner?.name })}
      dates={(rec) => [
        { label: t('ops.createdAt'), at: rec.created_at },
        { label: t('ops.submittedAt'), at: rec.submitted_at },
        { label: t('ops.confirmedAt'), at: rec.confirmed_at },
      ]}
    >
      {(rec) => {
        const editable = canEdit && rec.status === 'DRAFT';
        return (
          <>
            <DocumentLines
              lines={rec.lines}
              showTo={rec.status === 'IN_PROGRESS' || rec.status === 'DONE'} // bin dipilih di Putaway
              onDelete={editable ? (l) => void removeLineAsked(rec, l) : undefined}
              deleting={removeLine.isPending}
            />
            {editable && (
              <>
                <AddLineForm
                  onUnsaved={setUnsaved}
                  onAdd={async (line) => {
                    await addReceiptLineApi(id, line);
                    refresh();
                  }}
                />
                <DocumentAction
                  label={t('receipts.submit')}
                  blocked={
                    unsaved > 0
                      ? t('ops.unsavedLines', { n: unsaved })
                      : rec.lines.length === 0 && t('ops.needLines')
                  }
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
        );
      }}
    </DocumentPage>
  );
}
