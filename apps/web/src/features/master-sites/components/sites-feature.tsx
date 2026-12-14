'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SiteDto, WarehouseDto } from '@wms/contracts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable } from '@/components/blocks/data-table';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');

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

  const addSite = useMutation({
    mutationFn: () =>
      createSiteApi({
        code: newCode.trim().toUpperCase(),
        name: newName.trim(),
        address: newAddress.trim() || null,
      }),
    onSuccess: (s) => {
      toast.success(t('sites.siteCreated'));
      setNewCode('');
      setNewName('');
      setNewAddress('');
      refresh();
      onOpen(s.id);
    },
    onError: fail,
  });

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
      <PageHeader title={t('nav.master_sites')} description={t('sites.description')} />

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="max-w-sm"
          type="search"
          placeholder={t('app.search')}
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
              <button
                type="button"
                className="text-left font-medium hover:underline"
                onClick={() => onOpen(r.id)}
              >
                {r.name}
              </button>
            ),
          },
          { key: 'code', header: t('sites.code'), cell: (r) => r.code },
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
                      className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium"
                    >
                      {w.code}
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
                  aria-label={t('app.delete')}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('sites.confirmDeleteSite', { code: r.code }),
                      description: t('sites.confirmDeleteSiteDesc'),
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

      {canCreate ? (
        <form
          className="mt-6 flex flex-wrap items-end gap-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            addSite.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">{t('sites.code')}</label>
            <Input
              className="w-36 uppercase"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              required
              maxLength={30}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">{t('sites.name')}</label>
            <Input
              className="w-56"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
              maxLength={120}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">{t('sites.address')}</label>
            <Input
              className="w-64"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              maxLength={500}
              placeholder={t('sites.addressOptional')}
            />
          </div>
          <Button type="submit" disabled={addSite.isPending}>
            <Plus className="size-4" />
            {t('sites.addSite')}
          </Button>
        </form>
      ) : null}
    </>
  );
}

/** Ubah nama & alamat site. */
function SiteForm({ site }: { site: SiteDto }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [siteName, setSiteName] = useState(site.name);
  const [siteAddress, setSiteAddress] = useState(site.address ?? '');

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
      className="mb-6 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        saveSite.mutate();
      }}
    >
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">{t('sites.name')}</label>
        <Input
          className="w-56"
          value={siteName}
          onChange={(e) => setSiteName(e.target.value)}
          required
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">{t('sites.address')}</label>
        <Input
          className="w-72"
          value={siteAddress}
          onChange={(e) => setSiteAddress(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={saveSite.isPending}>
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

  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whTz, setWhTz] = useState<string>(TZ_PRESETS[0]);

  const refresh = () => void qc.invalidateQueries({ queryKey: sitesKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const addWh = useMutation({
    mutationFn: () =>
      createWarehouseApi({
        site_id: siteId,
        code: whCode.trim().toUpperCase(),
        name: whName.trim(),
        timezone: whTz.trim(),
      }),
    onSuccess: () => {
      toast.success(t('sites.warehouseCreated'));
      setWhCode('');
      setWhName('');
      setWhTz(TZ_PRESETS[0]);
      refresh();
    },
    onError: fail,
  });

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
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t('sites.backToSites')}
        </Button>
        <p className="text-muted-foreground">{t('errors.NOT_FOUND')}</p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4">
        <Button type="button" variant="ghost" className="-ml-2 mb-2" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t('sites.backToSites')}
        </Button>
        <PageHeader
          title={site?.name ?? '…'}
          description={t('sites.siteDetailHint', { code: site?.code ?? '' })}
        />
      </div>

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
          { key: 'code', header: t('sites.code'), cell: (r) => r.code },
          {
            key: 'name',
            header: t('sites.name'),
            cell: (r) =>
              canEdit ? (
                <WarehouseInlineEdit
                  key={`${r.id}-${r.name}-${r.timezone}`}
                  warehouse={r}
                  onSave={(p) => saveWh.mutate(p)}
                  busy={saveWh.isPending}
                />
              ) : (
                <span>
                  {r.name} <span className="text-muted-foreground">({r.timezone})</span>
                </span>
              ),
          },
          {
            key: 'tz',
            header: t('sites.timezone'),
            cell: (r) => r.timezone,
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
                  aria-label={t('app.delete')}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t('sites.confirmDeleteWarehouse', { code: r.code }),
                      description: t('sites.confirmDeleteWarehouseDesc'),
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

      {canCreate ? (
        <form
          className="mt-6 flex flex-wrap items-end gap-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            addWh.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">{t('sites.code')}</label>
            <Input
              className="w-36 uppercase"
              value={whCode}
              onChange={(e) => setWhCode(e.target.value)}
              required
              maxLength={30}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">{t('sites.name')}</label>
            <Input
              className="w-56"
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              required
              maxLength={120}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t('sites.timezone')}
            </label>
            <Select
              className="w-48"
              value={TZ_PRESETS.includes(whTz as (typeof TZ_PRESETS)[number]) ? whTz : ''}
              onChange={(e) => {
                if (e.target.value) setWhTz(e.target.value);
              }}
            >
              {TZ_PRESETS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
              <option value="">{t('sites.timezoneCustom')}</option>
            </Select>
          </div>
          {!TZ_PRESETS.includes(whTz as (typeof TZ_PRESETS)[number]) || whTz === '' ? (
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">IANA</label>
              <Input
                className="w-48"
                value={whTz === '' ? '' : whTz}
                onChange={(e) => setWhTz(e.target.value)}
                placeholder="Europe/Berlin"
                required
              />
            </div>
          ) : null}
          <Button type="submit" disabled={addWh.isPending}>
            <Plus className="size-4" />
            {t('sites.addWarehouse')}
          </Button>
        </form>
      ) : null}
    </>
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
      <Input className="w-40" value={name} onChange={(e) => setName(e.target.value)} />
      <Input className="w-40" value={tz} onChange={(e) => setTz(e.target.value)} />
      {dirty ? (
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => onSave({ id: warehouse.id, name: name.trim(), timezone: tz.trim() })}
        >
          {t('app.save')}
        </Button>
      ) : null}
    </div>
  );
}
