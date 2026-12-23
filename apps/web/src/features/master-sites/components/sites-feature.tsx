'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SiteDto, WarehouseDto } from '@wms/contracts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable, ErrorState, NarrowLine } from '@/components/blocks/data-table';
import { CodeText, EmptyState, PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Field, FormActions, FormPanel } from '@/features/shared/panel';
import { useUrlParam } from '@/lib/url-param';
import { errorText } from '@/services/http';
import {
  createSiteApi,
  createWarehouseApi,
  deleteSiteApi,
  deleteWarehouseApi,
  fetchSites,
  sitesKeys,
  updateSiteApi,
  updateWarehouseApi,
} from '../services/sites';

/** Zona waktu umum ID + UTC (boleh ketik IANA lain di input teks). */
const TZ_PRESETS = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC'] as const;

export function SitesFeature({
  canCreate,
  canEdit,
  canDelete,
}: {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [selectedId, setSelectedId] = useUrlParam('site');
  if (selectedId) {
    return (
      <SiteDetail
        siteId={selectedId}
        canCreate={canCreate}
        canEdit={canEdit}
        canDelete={canDelete}
        onBack={() => setSelectedId(null)}
      />
    );
  }
  return (
    <SiteList canCreate={canCreate} canDelete={canDelete} onOpen={(id) => setSelectedId(id)} />
  );
}

function SiteList({
  canCreate,
  canDelete,
  onOpen,
}: {
  canCreate: boolean;
  canDelete: boolean;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  const sites = useQuery({ queryKey: sitesKeys.list, queryFn: fetchSites });
  const rows = useMemo(() => {
    const all = sites.data ?? [];
    const qq = q.trim().toLowerCase();
    if (!qq) return all;
    return all.filter(
      (s) =>
        s.code.toLowerCase().includes(qq) ||
        s.name.toLowerCase().includes(qq) ||
        s.warehouses.some(
          (w) => w.code.toLowerCase().includes(qq) || w.name.toLowerCase().includes(qq),
        ),
    );
  }, [sites.data, q]);

  const refresh = () => void qc.invalidateQueries({ queryKey: sitesKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const removeSite = useMutation({
    mutationFn: (id: string) => deleteSiteApi(id),
    onSuccess: () => {
      toast.success(t('sites.siteDeleted'));
      refresh();
    },
    onError: fail,
  });

  return (
    <>
      <PageHeader
        title={t('nav.master_sites')}
        description={t('sites.description')}
        actions={
          canCreate && !creating ? (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {t('sites.addSite')}
            </Button>
          ) : null
        }
      />
      {creating && <NewSiteForm onClose={() => setCreating(false)} onCreated={onOpen} />}

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="max-w-sm"
          type="search"
          placeholder={t('app.search')}
          aria-label={t('app.search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <DataTable<SiteDto>
        caption={t('sites.sites')}
        rows={rows}
        loading={sites.isPending}
        fetching={sites.isFetching}
        error={sites.error}
        onRetry={() => sites.refetch()}
        emptyTitle={t('sites.emptySites')}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'site',
            header: t('sites.site'),
            cell: (r) => (
              <>
                <button
                  type="button"
                  className="text-left font-medium hover:underline"
                  onClick={() => onOpen(r.id)}
                >
                  {r.name}
                </button>
                <NarrowLine>
                  <CodeText>{r.code}</CodeText>
                </NarrowLine>
              </>
            ),
          },
          {
            key: 'code',
            header: t('sites.code'),
            cell: (r) => <CodeText>{r.code}</CodeText>,
            className: 'hidden @xl:table-cell',
          },
          {
            key: 'wh',
            header: t('sites.warehouses'),
            cell: (r) =>
              r.warehouses.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {r.warehouses.map((w) => (
                    <span
                      key={w.id}
                      className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-medium"
                    >
                      <CodeText>{w.code}</CodeText>
                    </span>
                  ))}
                </div>
              ),
          },
          {
            key: 'actions',
            header: '',
            cell: (r) =>
              canDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('app.delete')} ${r.code}`}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('sites.confirmDeleteSite', { code: r.code }),
                      description: t('sites.confirmDeleteSiteDesc'),
                      confirmLabel: t('sites.deleteSite'),
                      variant: 'destructive',
                    });
                    if (ok) removeSite.mutate(r.id);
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

function NewSiteForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  const add = useMutation({
    mutationFn: () =>
      createSiteApi({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim() || null,
      }),
    onSuccess: (s) => {
      toast.success(t('sites.siteCreated'));
      void qc.invalidateQueries({ queryKey: sitesKeys.all });
      onCreated(s.id);
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <FormPanel
      title={t('sites.addSite')}
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <Field id="site-code" label={t('sites.code')}>
        <Input
          id="site-code"
          className="font-mono uppercase"
          autoFocus
          required
          maxLength={30}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <Field id="site-name" label={t('sites.name')}>
        <Input
          id="site-name"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field id="site-address" label={t('sites.addressOptional')} className="md:col-span-2">
        <Input
          id="site-address"
          maxLength={500}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </Field>
      <FormActions onCancel={onClose} pending={add.isPending} />
    </FormPanel>
  );
}

/** Ubah nama & alamat site. */
function SiteForm({ site }: { site: SiteDto }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [siteName, setSiteName] = useState(site.name);
  const [siteAddress, setSiteAddress] = useState(site.address ?? '');
  const dirty = siteName !== site.name || siteAddress !== (site.address ?? '');

  const saveSite = useMutation({
    mutationFn: () =>
      updateSiteApi({
        id: site.id,
        name: siteName.trim(),
        address: siteAddress.trim() || null,
      }),
    onSuccess: () => {
      toast.success(t('sites.siteUpdated'));
      void qc.invalidateQueries({ queryKey: sitesKeys.all });
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <form
      className="mb-6 flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        saveSite.mutate();
      }}
    >
      <Field id="site-edit-name" label={t('sites.name')}>
        <Input
          id="site-edit-name"
          className="w-56"
          value={siteName}
          onChange={(e) => setSiteName(e.target.value)}
          required
        />
      </Field>
      <Field id="site-edit-address" label={t('sites.addressOptional')}>
        <Input
          id="site-edit-address"
          className="w-72 max-w-full"
          value={siteAddress}
          onChange={(e) => setSiteAddress(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="secondary" disabled={!dirty} loading={saveSite.isPending}>
        {t('app.save')}
      </Button>
    </form>
  );
}

function SiteDetail({
  siteId,
  canCreate,
  canEdit,
  canDelete,
  onBack,
}: {
  siteId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onBack: () => void;
}) {
  const t = useTranslations();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const sites = useQuery({ queryKey: sitesKeys.list, queryFn: fetchSites });
  const site = sites.data?.find((s) => s.id === siteId);

  const [creating, setCreating] = useState(false);

  const refresh = () => void qc.invalidateQueries({ queryKey: sitesKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const saveWh = useMutation({
    mutationFn: (p: { id: string; name: string; timezone: string }) => updateWarehouseApi(p),
    onSuccess: () => {
      toast.success(t('sites.warehouseUpdated'));
      refresh();
    },
    onError: fail,
  });

  const removeWh = useMutation({
    mutationFn: (id: string) => deleteWarehouseApi(id),
    onSuccess: () => {
      toast.success(t('sites.warehouseDeleted'));
      refresh();
    },
    onError: fail,
  });

  if (!site && !sites.isPending) {
    return (
      <div className="space-y-3">
        <Button type="button" variant="ghost" className="-ml-4" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t('sites.backToSites')}
        </Button>
        {sites.error ? (
          <ErrorState error={sites.error} onRetry={() => void sites.refetch()} />
        ) : (
          <EmptyState title={t('errors.NOT_FOUND')} />
        )}
      </div>
    );
  }

  return (
    <>
      <div className="mb-4">
        <Button type="button" variant="ghost" className="-ml-4" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t('sites.backToSites')}
        </Button>
        <PageHeader
          title={site?.name ?? '…'}
          description={t('sites.siteDetailHint', { code: site?.code ?? '' })}
          actions={
            site && canCreate && !creating ? (
              <Button type="button" onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden />
                {t('sites.addWarehouse')}
              </Button>
            ) : null
          }
        />
      </div>
      {creating && <NewWarehouseForm siteId={siteId} onClose={() => setCreating(false)} />}

      {site && canEdit ? (
        // key = nilai dari server → form terisi ulang hanya bila data site-nya berubah.
        <SiteForm key={JSON.stringify([site.id, site.name, site.address])} site={site} />
      ) : null}

      <DataTable<WarehouseDto>
        caption={t('sites.warehouses')}
        rows={site?.warehouses ?? []}
        loading={sites.isPending}
        fetching={sites.isFetching}
        error={sites.error}
        onRetry={() => sites.refetch()}
        emptyTitle={t('sites.emptyWarehouses')}
        rowKey={(r) => r.id}
        columns={[
          { key: 'code', header: t('sites.code'), cell: (r) => <CodeText>{r.code}</CodeText> },
          {
            key: 'name',
            header: canEdit ? `${t('sites.name')} · ${t('sites.timezone')}` : t('sites.name'),
            cell: (r) =>
              canEdit ? (
                <WarehouseInlineEdit
                  key={`${r.id}-${r.name}-${r.timezone}`}
                  warehouse={r}
                  onSave={(p) => saveWh.mutate(p)}
                  busy={saveWh.isPending}
                />
              ) : (
                r.name
              ),
          },
          // Saat boleh mengubah, zona waktu sudah jadi isian di kolom sebelumnya.
          ...(canEdit
            ? []
            : [
                {
                  key: 'tz',
                  header: t('sites.timezone'),
                  cell: (r: WarehouseDto) => r.timezone,
                },
              ]),
          {
            key: 'actions',
            header: '',
            cell: (r) =>
              canDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('app.delete')} ${r.code}`}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('sites.confirmDeleteWarehouse', { code: r.code }),
                      description: t('sites.confirmDeleteWarehouseDesc'),
                      confirmLabel: t('sites.deleteWarehouse'),
                      variant: 'destructive',
                    });
                    if (ok) removeWh.mutate(r.id);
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

function NewWarehouseForm({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [preset, setPreset] = useState<string>(TZ_PRESETS[0]); // '' = isi sendiri
  const [customTz, setCustomTz] = useState('');

  const add = useMutation({
    mutationFn: () =>
      createWarehouseApi({
        site_id: siteId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        timezone: preset || customTz.trim(),
      }),
    onSuccess: () => {
      toast.success(t('sites.warehouseCreated'));
      void qc.invalidateQueries({ queryKey: sitesKeys.all });
      onClose();
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <FormPanel
      title={t('sites.addWarehouse')}
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <Field id="wh-code" label={t('sites.code')}>
        <Input
          id="wh-code"
          className="font-mono uppercase"
          autoFocus
          required
          maxLength={30}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <Field id="wh-name" label={t('sites.name')}>
        <Input
          id="wh-name"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field id="wh-tz" label={t('sites.timezone')}>
        <Select id="wh-tz" value={preset} onChange={(e) => setPreset(e.target.value)}>
          {TZ_PRESETS.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
          <option value="">{t('sites.timezoneCustom')}</option>
        </Select>
      </Field>
      {preset === '' && (
        <Field id="wh-tz-custom" label={t('sites.timezoneIana')}>
          <Input
            id="wh-tz-custom"
            required
            placeholder="Europe/Berlin"
            value={customTz}
            onChange={(e) => setCustomTz(e.target.value)}
          />
        </Field>
      )}
      <FormActions onCancel={onClose} pending={add.isPending} />
    </FormPanel>
  );
}

function WarehouseInlineEdit({
  warehouse,
  onSave,
  busy,
}: {
  warehouse: WarehouseDto;
  onSave: (p: { id: string; name: string; timezone: string }) => void;
  busy: boolean;
}) {
  const t = useTranslations();
  const [name, setName] = useState(warehouse.name);
  const [tz, setTz] = useState(warehouse.timezone);
  const dirty = name !== warehouse.name || tz !== warehouse.timezone;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        className="w-40"
        aria-label={`${t('sites.name')} ${warehouse.code}`}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        className="w-40"
        aria-label={`${t('sites.timezone')} ${warehouse.code}`}
        value={tz}
        onChange={(e) => setTz(e.target.value)}
      />
      {dirty ? (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => onSave({ id: warehouse.id, name: name.trim(), timezone: tz.trim() })}
        >
          {t('app.save')}
        </Button>
      ) : null}
    </div>
  );
}
