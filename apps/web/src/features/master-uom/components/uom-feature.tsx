'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UomCategoryDto, UomDto, UomType } from '@wms/contracts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import {
  DataTable,
  NarrowLine,
  ErrorState,
  tableFrame,
  tableHead,
  tableRow,
} from '@/components/blocks/data-table';
import { EmptyState, PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { FieldError, Input, Select } from '@/components/ui/input';
import { Field, FormActions, FormPanel } from '@/features/shared/panel';
import { cn } from '@/lib/cn';
import { parseDecimal } from '@/lib/number';
import { useUrlParam } from '@/lib/url-param';
import { errorText } from '@/services/http';
import {
  createUomApi,
  createUomCategoryApi,
  deleteUomApi,
  deleteUomCategoryApi,
  fetchUomCategories,
  fetchUomList,
  updateUomApi,
  uomKeys,
} from '../services/uom';
import { UomConvertPanel } from './uom-convert-panel';

export function UomFeature({
  canCreate,
  canEdit,
  canDelete,
}: {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [selectedId, setSelectedId] = useUrlParam('category');
  if (selectedId) {
    return (
      <CategoryDetail
        categoryId={selectedId}
        canCreate={canCreate}
        canEdit={canEdit}
        canDelete={canDelete}
        onBack={() => setSelectedId(null)}
      />
    );
  }
  return (
    <CategoryList canCreate={canCreate} canDelete={canDelete} onOpen={(id) => setSelectedId(id)} />
  );
}

function CategoryList({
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

  const cats = useQuery({ queryKey: uomKeys.categories, queryFn: fetchUomCategories });
  const rows = useMemo(() => {
    const all = cats.data ?? [];
    const qq = q.trim().toLowerCase();
    if (!qq) return all;
    return all.filter(
      (c) =>
        c.code.toLowerCase().includes(qq) ||
        c.name.toLowerCase().includes(qq) ||
        c.uoms.some((u) => u.code.toLowerCase().includes(qq) || u.name.toLowerCase().includes(qq)),
    );
  }, [cats.data, q]);

  const refresh = () => void qc.invalidateQueries({ queryKey: uomKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const removeCat = useMutation({
    mutationFn: (id: string) => deleteUomCategoryApi(id),
    onSuccess: () => {
      toast.success(t('uom.categoryDeleted'));
      refresh();
    },
    onError: fail,
  });

  return (
    <>
      <PageHeader
        title={t('nav.master_uom')}
        description={t('uom.description')}
        actions={
          canCreate && !creating ? (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {t('uom.addCategory')}
            </Button>
          ) : null
        }
      />
      {creating && <NewCategoryForm onClose={() => setCreating(false)} onCreated={onOpen} />}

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

      <DataTable<UomCategoryDto>
        caption={t('uom.categories')}
        rows={rows}
        loading={cats.isPending}
        fetching={cats.isFetching}
        error={cats.error}
        onRetry={() => cats.refetch()}
        emptyTitle={t('uom.emptyCategories')}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'cat',
            header: t('uom.category'),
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
                  <div className="mt-1">
                    <UnitChips units={r.uoms} />
                  </div>
                </NarrowLine>
              </>
            ),
          },
          {
            key: 'uoms',
            header: t('uom.units'),
            cell: (r) => <UnitChips units={r.uoms} />,
            className: 'hidden @xl:table-cell',
          },
          {
            key: 'act',
            header: <span className="sr-only">{t('app.actions')}</span>,
            className: 'w-24 text-right',
            cell: (r) => (
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => onOpen(r.id)}>
                  {t('app.edit')}
                </Button>
                {canDelete && r.uom_count === 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`${t('app.delete')} ${r.name}`}
                    onClick={async () => {
                      const yes = await confirm({
                        title: t('uom.confirmDeleteCategory', { code: r.code }),
                        confirmLabel: t('app.delete'),
                        variant: 'destructive',
                      });
                      if (yes) removeCat.mutate(r.id);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

function NewCategoryForm({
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

  const add = useMutation({
    mutationFn: () => createUomCategoryApi({ code: code.trim().toUpperCase(), name: name.trim() }),
    onSuccess: (c) => {
      toast.success(t('uom.categoryCreated'));
      void qc.invalidateQueries({ queryKey: uomKeys.all });
      onCreated(c.id);
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <FormPanel
      title={t('uom.addCategory')}
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <Field id="cat-code" label={t('uom.code')}>
        <Input
          id="cat-code"
          className="font-mono uppercase"
          autoFocus
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <Field id="cat-name" label={t('uom.categoryName')} className="md:col-span-3">
        <Input id="cat-name" required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <FormActions onCancel={onClose} pending={add.isPending} />
    </FormPanel>
  );
}

function CategoryDetail({
  categoryId,
  canCreate,
  canEdit,
  canDelete,
  onBack,
}: {
  categoryId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onBack: () => void;
}) {
  const t = useTranslations();
  const confirm = useConfirm();
  const qc = useQueryClient();

  const cats = useQuery({ queryKey: uomKeys.categories, queryFn: fetchUomCategories });
  const category = cats.data?.find((c) => c.id === categoryId);

  const list = useQuery({
    queryKey: uomKeys.list({ category_id: categoryId, page: 1, per_page: 200 }),
    queryFn: () => fetchUomList({ category_id: categoryId, page: 1, per_page: 200 }),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];

  const [creating, setCreating] = useState(false);

  const refresh = () => void qc.invalidateQueries({ queryKey: uomKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const saveLine = useMutation({
    mutationFn: (row: { id: string; name: string; uom_type: UomType; ratio: number }) =>
      updateUomApi(row),
    onSuccess: () => {
      toast.success(t('uom.updated'));
      refresh();
    },
    onError: fail,
  });

  const toggle = useMutation({
    mutationFn: (i: UomDto) => updateUomApi({ id: i.id, is_active: !i.is_active }),
    onSuccess: () => refresh(),
    onError: fail,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteUomApi(id),
    onSuccess: () => {
      toast.success(t('uom.unitDeleted'));
      refresh();
    },
    onError: fail,
  });

  const typeLabel = (ty: UomType) => t(`uom.type.${ty}`);

  // URL bisa menunjuk kategori yang sudah dihapus: jangan tampilkan form satuan untuknya.
  if (!category && !cats.isPending) {
    return (
      <div className="space-y-3">
        <Button type="button" variant="ghost" className="-ml-4" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t('uom.backToCategories')}
        </Button>
        {cats.error ? (
          <ErrorState error={cats.error} onRetry={() => void cats.refetch()} />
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
          {t('uom.backToCategories')}
        </Button>
      </div>

      <PageHeader
        title={category?.name ?? t('uom.category')}
        description={t('uom.categoryDetailHint')}
        actions={
          category && canCreate && !creating ? (
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {t('uom.addUnit')}
            </Button>
          ) : null
        }
      />
      {creating && (
        <NewUnitForm
          categoryId={categoryId}
          hasReference={rows.some((r) => r.is_reference)}
          onClose={() => setCreating(false)}
        />
      )}

      <div className={cn(tableFrame, 'mb-6')}>
        <table className="w-full text-sm">
          <caption className="sr-only">{t('uom.units')}</caption>
          <thead className={tableHead}>
            <tr>
              <th className="px-3 py-2 font-medium">{t('uom.unitName')}</th>
              <th className="hidden px-3 py-2 font-medium @xl:table-cell">{t('uom.typeLabel')}</th>
              <th className="px-3 py-2 font-medium">{t('uom.ratio')}</th>
              <th className="px-3 py-2 font-medium">{t('uom.active')}</th>
              <th className="px-3 py-2">
                <span className="sr-only">{t('app.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <UomLine
                key={r.id}
                row={r}
                canEdit={canEdit}
                canDelete={canDelete}
                typeLabel={typeLabel}
                busy={saveLine.isPending || remove.isPending || toggle.isPending}
                onSave={(v) => saveLine.mutateAsync({ id: r.id, ...v })}
                onToggle={() => toggle.mutate(r)}
                onDelete={async () => {
                  const yes = await confirm({
                    title: t('uom.confirmDelete', { name: r.name }),
                    description: t('uom.confirmDeleteDesc'),
                    confirmLabel: t('app.delete'),
                    variant: 'destructive',
                  });
                  if (yes) remove.mutate(r.id);
                }}
              />
            ))}
          </tbody>
        </table>
        {!rows.length && !list.isPending && (
          <p className="text-muted-foreground p-4 text-sm">{t('uom.noUnits')}</p>
        )}
      </div>

      <UomConvertPanel categoryId={categoryId} />
    </>
  );
}

/** Satuan dalam kategori; yang jadi referensi ditandai dengan kata, bukan hanya warna. */
function UnitChips({ units }: { units: UomCategoryDto['uoms'] }) {
  const t = useTranslations();
  return (
    <div className="flex flex-wrap gap-1.5">
      {units.map((u) => (
        <span
          key={u.id}
          className={cn(
            'rounded-md border px-2 py-0.5 text-xs whitespace-nowrap',
            u.is_reference
              ? 'border-primary bg-primary-subtle text-foreground'
              : 'border-border bg-surface-2 text-foreground',
            !u.is_active && 'opacity-50',
          )}
        >
          {u.name}
          {u.is_reference && ` (${t('uom.referenceShort')})`}
        </span>
      ))}
      {!units.length && <span className="text-muted-foreground text-xs">{t('uom.noUnits')}</span>}
    </div>
  );
}

/** Kode error rasio (kunci di `uom.*`), atau null bila sah. */
function ratioError(type: UomType, ratio: number | null) {
  if (ratio === null || !(ratio > 0)) return 'ratioInvalid' as const;
  if (type !== 'reference' && ratio < 1) return 'ratioMustBeAtLeastOne' as const;
  return null;
}

function NewUnitForm({
  categoryId,
  hasReference,
  onClose,
}: {
  categoryId: string;
  /** Kategori kosong → satuan pertama otomatis jadi referensi. */
  hasReference: boolean;
  onClose: () => void;
}) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [type, setType] = useState<UomType>(hasReference ? 'bigger' : 'reference');
  const [ratioText, setRatioText] = useState('1');
  const [error, setError] = useState<string>();

  const add = useMutation({
    mutationFn: (ratio: number) =>
      createUomApi({ name: name.trim(), category_id: categoryId, uom_type: type, ratio }),
    onSuccess: () => {
      toast.success(t('uom.created'));
      void qc.invalidateQueries({ queryKey: uomKeys.all });
      onClose();
    },
    onError: (e) => toast.error(errorText(t, e)),
  });

  return (
    <FormPanel
      title={t('uom.addUnit')}
      onSubmit={(e) => {
        e.preventDefault();
        const ratio = parseDecimal(ratioText);
        const invalid = ratioError(type, ratio);
        setError(invalid ? t(`uom.${invalid}`) : undefined);
        if (!invalid) add.mutate(ratio!);
      }}
    >
      <Field id="uom-name" label={t('uom.unitName')}>
        <Input
          id="uom-name"
          autoFocus
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field id="uom-type" label={t('uom.typeLabel')} className="md:col-span-2">
        <Select
          id="uom-type"
          value={type}
          onChange={(e) => {
            const next = e.target.value as UomType;
            setType(next);
            setError(undefined);
            if (next === 'reference') setRatioText('1');
          }}
        >
          <option value="reference">{t('uom.type.reference')}</option>
          <option value="bigger">{t('uom.type.bigger')}</option>
          <option value="smaller">{t('uom.type.smaller')}</option>
        </Select>
      </Field>
      <Field id="uom-ratio" label={t('uom.ratio')}>
        <Input
          id="uom-ratio"
          type="text"
          inputMode="decimal"
          disabled={type === 'reference'}
          placeholder={t('uom.ratioPlaceholder')}
          aria-invalid={!!error}
          aria-describedby="uom-ratio-e"
          value={ratioText}
          onChange={(e) => {
            setRatioText(e.target.value);
            setError(undefined);
          }}
        />
        <FieldError id="uom-ratio-e" message={error} />
      </Field>
      <FormActions onCancel={onClose} pending={add.isPending} />
    </FormPanel>
  );
}

function UomLine({
  row,
  canEdit,
  canDelete,
  typeLabel,
  busy,
  onSave,
  onToggle,
  onDelete,
}: {
  row: UomDto;
  canEdit: boolean;
  canDelete: boolean;
  typeLabel: (t: UomType) => string;
  busy: boolean;
  onSave: (v: { name: string; uom_type: UomType; ratio: number }) => Promise<unknown> | void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(row.name);
  const [uomType, setUomType] = useState<UomType>(row.uom_type);
  const [ratio, setRatio] = useState(row.ratio);

  if (!editing) {
    return (
      <tr className={tableRow}>
        <td className="px-3 py-2 font-medium">
          {row.name}
          <NarrowLine>{typeLabel(row.uom_type)}</NarrowLine>
        </td>
        <td className="text-muted-foreground hidden px-3 py-2 text-xs @xl:table-cell">
          {typeLabel(row.uom_type)}
        </td>
        <td className="px-3 py-2 font-mono">{row.ratio}</td>
        <td className="px-3 py-2">
          <input
            type="checkbox"
            className="size-4"
            checked={row.is_active}
            disabled={!canEdit || busy}
            onChange={onToggle}
            aria-label={`${t('uom.active')} ${row.name}`}
          />
        </td>
        <td className="px-3 py-2 text-right">
          <div className="flex justify-end gap-2">
            {canEdit && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setName(row.name);
                  setUomType(row.uom_type);
                  setRatio(row.ratio);
                  setEditing(true);
                }}
              >
                {t('app.edit')}
              </Button>
            )}
            {canDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || row.used}
                aria-label={`${t('app.delete')} ${row.name}`}
                onClick={onDelete}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        </td>
      </tr>
    );
  }

  const save = async () => {
    const n = parseDecimal(ratio);
    const invalid = ratioError(uomType, n);
    if (invalid) {
      toast.error(t(`uom.${invalid}`));
      return;
    }
    await onSave({ name, uom_type: uomType, ratio: n! });
    setEditing(false);
  };

  // Satu sel selebar tabel: isiannya bersusun di tabel sempit, sebaris di tabel lebar.
  return (
    <tr className={tableRow}>
      <td colSpan={5} className="py-4">
        <form
          className="grid items-end gap-3 @2xl:grid-cols-[1fr_1fr_8rem_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            save().catch(() => undefined); // gagal: form tetap terbuka, pesannya dari onError
          }}
        >
          <Field id={`uom-name-${row.id}`} label={t('uom.unitName')}>
            <Input
              id={`uom-name-${row.id}`}
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field id={`uom-type-${row.id}`} label={t('uom.typeLabel')}>
            <Select
              id={`uom-type-${row.id}`}
              value={uomType}
              onChange={(e) => {
                const next = e.target.value as UomType;
                setUomType(next);
                if (next === 'reference') setRatio('1');
              }}
            >
              <option value="reference">{typeLabel('reference')}</option>
              <option value="bigger">{typeLabel('bigger')}</option>
              <option value="smaller">{typeLabel('smaller')}</option>
            </Select>
          </Field>
          <Field id={`uom-ratio-${row.id}`} label={t('uom.ratio')}>
            <Input
              id={`uom-ratio-${row.id}`}
              type="text"
              inputMode="decimal"
              disabled={uomType === 'reference'}
              value={ratio}
              placeholder={t('uom.ratioPlaceholder')}
              onChange={(e) => setRatio(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              {t('app.cancel')}
            </Button>
            <Button type="submit" loading={busy}>
              {t('app.save')}
            </Button>
          </div>
        </form>
      </td>
    </tr>
  );
}
