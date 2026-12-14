'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LocationDto, PhysicalLocationType } from '@wms/contracts';
import { PHYSICAL_LOCATION_TYPES } from '@wms/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable } from '@/components/blocks/data-table';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { errorText } from '@/services/http';
import { fetchWarehouseOptions } from '@/features/master-sites/services/sites';
import {
  createLocationApi,
  deleteLocationApi,
  fetchLocations,
  locationKeys,
  updateLocationApi,
} from '../services/locations';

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
  const [warehouseId, setWarehouseId] = useState('');
  const [includeSystem, setIncludeSystem] = useState(false);
  const [code, setCode] = useState('');
  const [type, setType] = useState<PhysicalLocationType>('STOCK');
  const [newWh, setNewWh] = useState('');

  const warehouses = useQuery({
    queryKey: ['master-sites', 'warehouses'],
    queryFn: fetchWarehouseOptions,
  });

  const listQ = {
    page: 1,
    per_page: 200,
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

  const refresh = () => void qc.invalidateQueries({ queryKey: locationKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const add = useMutation({
    mutationFn: () =>
      createLocationApi({
        warehouse_id: newWh || warehouseId || warehouses.data?.[0]?.id || '',
        code: code.trim().toUpperCase(),
        type,
        is_usable: true,
      }),
    onSuccess: () => {
      toast.success(t('locations.created'));
      setCode('');
      refresh();
    },
    onError: fail,
  });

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
      <PageHeader title={t('nav.master_locations')} description={t('locations.description')} />

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          type="search"
          placeholder={t('app.search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          className="w-48"
          value={warehouseId}
          onChange={(e) => setWarehouseId(e.target.value)}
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
            onChange={(e) => setIncludeSystem(e.target.checked)}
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
        columns={[
          { key: 'code', header: t('locations.code'), cell: (r) => r.code },
          {
            key: 'wh',
            header: t('locations.warehouse'),
            cell: (r) => r.warehouse?.code ?? t('locations.system'),
          },
          {
            key: 'type',
            header: t('locations.type'),
            cell: (r) => t(`locations.types.${r.type}`),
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
                  aria-label={t('app.delete')}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('locations.confirmDelete', { code: r.code }),
                      description: t('locations.confirmDeleteDesc'),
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

      {canCreate ? (
        <form
          className="mt-6 flex flex-wrap items-end gap-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t('locations.warehouse')}
            </label>
            <Select
              className="w-48"
              value={newWh || warehouseId || warehouses.data?.[0]?.id || ''}
              onChange={(e) => setNewWh(e.target.value)}
              required
            >
              {(warehouses.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t('locations.code')}
            </label>
            <Input
              className="w-40 uppercase"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="A-01-01-03"
              required
              maxLength={60}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t('locations.type')}
            </label>
            <Select
              className="w-40"
              value={type}
              onChange={(e) => setType(e.target.value as PhysicalLocationType)}
            >
              {PHYSICAL_LOCATION_TYPES.map((ty) => (
                <option key={ty} value={ty}>
                  {t(`locations.types.${ty}`)}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" disabled={add.isPending || !warehouses.data?.length}>
            <Plus className="size-4" />
            {t('locations.add')}
          </Button>
        </form>
      ) : null}
    </>
  );
}
