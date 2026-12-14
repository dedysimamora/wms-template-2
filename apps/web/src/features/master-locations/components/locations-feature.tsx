'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LocationDto, PhysicalLocationType } from '@wms/contracts';
import { PHYSICAL_LOCATION_TYPES } from '@wms/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable, NarrowLine } from '@/components/blocks/data-table';
import { CodeText, PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Field, FormActions, FormPanel } from '@/features/shared/panel';
import { errorText } from '@/services/http';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import { useClampPage } from '@/lib/paging';
import {
  createLocationApi,
  deleteLocationApi,
  fetchLocations,
  locationKeys,
  updateLocationApi,
} from '../services/locations';

const PER_PAGE = 50;

export function LocationsFeature({
  canCreate,
  canEdit,
  canDelete,
}: {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [warehouseId, setWarehouseId] = useState('');
  const [includeSystem, setIncludeSystem] = useState(false);
  const [creating, setCreating] = useState(false);

  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });

  const listQ = {
    page,
    per_page: PER_PAGE,
    q: q || undefined,
    warehouse_id: warehouseId || undefined,
    include_system: includeSystem,
  };

  const list = useQuery({
    queryKey: locationKeys.list(listQ),
    queryFn: () => fetchLocations(listQ),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const total = list.data?.meta?.total;
  useClampPage(page, setPage, PER_PAGE, total);

  const refresh = () => void qc.invalidateQueries({ queryKey: locationKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const toggleUsable = useMutation({
    mutationFn: (r: LocationDto) => updateLocationApi({ id: r.id, is_usable: !r.is_usable }),
    onSuccess: () => refresh(),
    onError: fail,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteLocationApi(id),
    onSuccess: (r) => {
      toast.success(r.deactivated ? t('locations.deactivated') : t('locations.deleted'));
      refresh();
    },
    onError: fail,
  });

  return (
    <>
      <PageHeader
        title={t('nav.master_locations')}
        description={t('locations.description')}
        actions={
          canCreate && !creating ? (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {t('locations.add')}
            </Button>
          ) : null
        }
      />
      {creating && (
        <NewLocationForm defaultWarehouseId={warehouseId} onClose={() => setCreating(false)} />
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          type="search"
          placeholder={t('app.search')}
          aria-label={t('app.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Select
          className="w-48"
          aria-label={t('locations.warehouse')}
          value={warehouseId}
          onChange={(e) => {
            setWarehouseId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('locations.allWarehouses')}</option>
          {(warehouses.data ?? []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={includeSystem}
            onChange={(e) => {
              setIncludeSystem(e.target.checked);
              setPage(1);
            }}
          />
          {t('locations.includeSystem')}
        </label>
      </div>

      <DataTable<LocationDto>
        caption={t('locations.title')}
        rows={rows}
        loading={list.isPending}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        emptyTitle={t('locations.empty')}
        rowKey={(r) => r.id}
        page={page}
        perPage={PER_PAGE}
        total={total}
        onPage={setPage}
        columns={[
          {
            key: 'code',
            header: t('locations.code'),
            cell: (r) => (
              <>
                <CodeText>{r.code}</CodeText>
                <NarrowLine>
                  {r.warehouse ? <CodeText>{r.warehouse.code}</CodeText> : t('locations.system')}
                  {' · '}
                  {t(`locations.types.${r.type}`)}
                </NarrowLine>
              </>
            ),
          },
          {
            key: 'wh',
            header: t('locations.warehouse'),
            cell: (r) =>
              r.warehouse ? <CodeText>{r.warehouse.code}</CodeText> : t('locations.system'),
            className: 'hidden @xl:table-cell',
          },
          {
            key: 'type',
            header: t('locations.type'),
            cell: (r) => t(`locations.types.${r.type}`),
            className: 'hidden @xl:table-cell',
          },
          {
            key: 'usable',
            header: t('locations.usable'),
            cell: (r) =>
              r.is_system ? (
                r.is_usable ? (
                  '✓'
                ) : (
                  '—'
                )
              ) : (
                <input
                  type="checkbox"
                  className="size-4"
                  aria-label={`${t('locations.usable')} ${r.code}`}
                  checked={r.is_usable}
                  disabled={!canEdit || toggleUsable.isPending}
                  onChange={() => toggleUsable.mutate(r)}
                />
              ),
          },
          {
            key: 'actions',
            header: '',
            cell: (r) =>
              canDelete && !r.is_system ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('app.delete')} ${r.code}`}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('locations.confirmDelete', { code: r.code }),
                      description: t('locations.confirmDeleteDesc'),
                      confirmLabel: t('locations.delete'),
                      variant: 'destructive',
                    });
                    if (ok) remove.mutate(r.id);
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null,
          },
        ]}
      />
    </>
  );
}

/** Tetap terbuka setelah simpan: bin biasanya ditambah beberapa sekaligus. */
function NewLocationForm({
  defaultWarehouseId,
  onClose,
}: {
  /** Gudang yang sedang difilter di tabel. */
  defaultWarehouseId: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const qc = useQueryClient();
  const codeRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [type, setType] = useState<PhysicalLocationType>('STOCK');
  const [picked, setPicked] = useState(defaultWarehouseId);
  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });
  const options = warehouses.data ?? [];
  const warehouseId = picked || (options.length === 1 ? options[0]!.id : '');

  const add = useMutation({
    mutationFn: () =>
      createLocationApi({
        warehouse_id: warehouseId,
        code: code.trim().toUpperCase(),
        type,
        is_usable: true,
      }),
    onSuccess: () => {
      toast.success(t('locations.created'));
      setCode('');
      codeRef.current?.focus();
      void qc.invalidateQueries({ queryKey: locationKeys.all });
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <FormPanel
      title={t('locations.add')}
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <Field id="loc-warehouse" label={t('locations.warehouse')} className="md:col-span-2">
        <Select
          id="loc-warehouse"
          autoFocus
          required
          value={warehouseId}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="">{t('ops.chooseWarehouse')}</option>
          {options.map((w) => (
            <option key={w.id} value={w.id}>
              {w.code} — {w.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="loc-code" label={t('locations.code')}>
        <Input
          ref={codeRef}
          id="loc-code"
          className="font-mono uppercase"
          placeholder="A-01-01-03"
          required
          maxLength={60}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <Field id="loc-type" label={t('locations.type')}>
        <Select
          id="loc-type"
          value={type}
          onChange={(e) => setType(e.target.value as PhysicalLocationType)}
        >
          {PHYSICAL_LOCATION_TYPES.map((ty) => (
            <option key={ty} value={ty}>
              {t(`locations.types.${ty}`)}
            </option>
          ))}
        </Select>
      </Field>
      <FormActions onCancel={onClose} cancelLabel={t('app.close')} pending={add.isPending} />
    </FormPanel>
  );
}
