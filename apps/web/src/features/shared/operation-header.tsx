'use client';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { FieldError, Select } from '@/components/ui/input';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import { Field, FormActions, FormPanel } from './panel';

/**
 * Kepala halaman dokumen (receipt, delivery, transfer) + form buat dokumen. Gudang wajib dipilih
 * sendiri; hanya terisi otomatis bila gudangnya memang cuma satu.
 */
export function OperationHeader({
  title,
  description,
  newLabel,
  canCreate,
  onCreate,
}: {
  title: string;
  description: string;
  newLabel: string;
  canCreate: boolean;
  /** Ditolak (reject) = form tetap terbuka; pesan error ditampilkan pemanggil. */
  onCreate: (warehouseId: string) => Promise<unknown>;
}) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          canCreate && !creating ? (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {newLabel}
            </Button>
          ) : null
        }
      />
      {creating && (
        <CreateForm title={newLabel} onCreate={onCreate} onClose={() => setCreating(false)} />
      )}
    </>
  );
}

function CreateForm({
  title,
  onCreate,
  onClose,
}: {
  title: string;
  onCreate: (warehouseId: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTranslations('ops');
  const [picked, setPicked] = useState('');
  const [pending, setPending] = useState(false);
  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });
  const options = warehouses.data ?? [];
  const warehouseId = picked || (options.length === 1 ? options[0]!.id : '');

  return (
    <FormPanel
      title={title}
      onSubmit={(e) => {
        e.preventDefault();
        if (!warehouseId || pending) return;
        setPending(true);
        onCreate(warehouseId).then(onClose, () => setPending(false));
      }}
    >
      <Field id="op-warehouse" label={t('warehouse')} className="md:col-span-2">
        <Select
          id="op-warehouse"
          autoFocus
          required
          aria-describedby="op-warehouse-e"
          value={warehouseId}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="">{t('chooseWarehouse')}</option>
          {options.map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </Select>
        <FieldError
          id="op-warehouse-e"
          message={warehouses.isError ? t('warehouseError') : undefined}
        />
      </Field>
      <FormActions
        onCancel={onClose}
        submitLabel={t('create')}
        pending={pending}
        disabled={!warehouseId}
      />
    </FormPanel>
  );
}
