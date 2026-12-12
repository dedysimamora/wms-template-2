'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UomCategoryDto, UomDto, UomType } from '@wms/contracts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/blocks/confirm-dialog';
import { DataTable, tableFrame, tableHead, tableRow } from '@/components/blocks/data-table';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { parseDecimal } from '@/lib/number';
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');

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

  const addCat = useMutation({
    mutationFn: () =>
      createUomCategoryApi({ code: newCode.trim().toUpperCase(), name: newName.trim() }),
    onSuccess: (c) => {
      toast.success(t('uom.categoryCreated'));
      setNewCode('');
      setNewName('');
      refresh();
      onOpen(c.id);
    },
    onError: fail,
  });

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
      <PageHeader title={t('nav.master_uom')} description={t('uom.description')} />

      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="max-w-sm"
          type="search"
          placeholder={t('app.search')}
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
              <button
                type="button"
                className="text-left font-medium hover:underline"
                onClick={() => onOpen(r.id)}
              >
                {r.name}
              </button>
            ),
          },
          {
            key: 'uoms',
            header: t('uom.units'),
            cell: (r) => (
              <div className="flex flex-wrap gap-1.5">
                {r.uoms.map((u) => (
                  <span
                    key={u.id}
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-xs',
                      u.is_reference
                        ? 'border-transparent bg-teal-700 text-white'
                        : 'border-border bg-surface-2 text-foreground',
                      !u.is_active && 'opacity-50',
                    )}
                  >
                    {u.name}
                  </span>
                ))}
                {!r.uoms.length && (
                  <span className="text-muted-foreground text-xs">{t('uom.noUnits')}</span>
                )}
              </div>
            ),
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

      {canCreate && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Input
            className="w-28 font-mono uppercase"
            placeholder={t('uom.code')}
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
          />
          <Input
            className="min-w-40 flex-1"
            placeholder={t('uom.categoryName')}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button
            type="button"
            disabled={!newCode.trim() || !newName.trim() || addCat.isPending}
            loading={addCat.isPending}
            onClick={() => addCat.mutate()}
          >
            <Plus className="size-4" />
            {t('uom.addCategory')}
          </Button>
        </div>
      )}
    </>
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

  const [draft, setDraft] = useState<{
    name: string;
    uom_type: UomType;
    ratio: string;
  } | null>(null);

  const refresh = () => void qc.invalidateQueries({ queryKey: uomKeys.all });
  const fail = (e: unknown) => toast.error(errorText(t, e));

  const saveLine = useMutation({
    mutationFn: async (row: { id?: string; name: string; uom_type: UomType; ratio: number }) => {
      if (row.id) {
        return updateUomApi({
          id: row.id,
          name: row.name,
          uom_type: row.uom_type,
          ratio: row.ratio,
        });
      }
      return createUomApi({
        name: row.name,
        category_id: categoryId,
        uom_type: row.uom_type,
        ratio: row.ratio,
      });
    },
    onSuccess: (_r, v) => {
      toast.success(t(v.id ? 'uom.updated' : 'uom.created'));
      setDraft(null);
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

  return (
    <>
      <div className="mb-4">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t('uom.backToCategories')}
        </Button>
      </div>

      <PageHeader
        title={category?.name ?? t('uom.category')}
        description={t('uom.categoryDetailHint')}
      />

      <div className={cn(tableFrame, 'mb-6')}>
        <table className="w-full min-w-[720px] text-sm">
          <caption className="sr-only">{t('uom.units')}</caption>
          <thead className={tableHead}>
            <tr>
              <th className="px-3 py-2 font-medium">{t('uom.unitName')}</th>
              <th className="px-3 py-2 font-medium">{t('uom.typeLabel')}</th>
              <th className="px-3 py-2 font-medium">{t('uom.ratio')}</th>
              <th className="px-3 py-2 font-medium">{t('uom.active')}</th>
              <th className="px-3 py-2" />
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
            {draft && (
              <tr className={tableRow}>
                <td className="px-3 py-2">
                  <Input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder={t('uom.unitName')}
                  />
                </td>
                <td className="px-3 py-2">
                  <Select
                    value={draft.uom_type}
                    onChange={(e) => {
                      const uom_type = e.target.value as UomType;
                      setDraft({
                        ...draft,
                        uom_type,
                        ratio: uom_type === 'reference' ? '1' : draft.ratio,
                      });
                    }}
                  >
                    <option value="reference">{typeLabel('reference')}</option>
                    <option value="bigger">{typeLabel('bigger')}</option>
                    <option value="smaller">{typeLabel('smaller')}</option>
                  </Select>
                </td>
                <td className="px-3 py-2">
                  <Input
                    type="text"
                    inputMode="decimal"
                    disabled={draft.uom_type === 'reference'}
                    value={draft.ratio}
                    placeholder={t('uom.ratioPlaceholder')}
                    onChange={(e) => setDraft({ ...draft, ratio: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">—</td>
                <td className="px-3 py-2 text-right">
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
                      {t('app.cancel')}
                    </Button>
                    <Button
                      type="button"
                      loading={saveLine.isPending}
                      disabled={!draft.name.trim()}
                      onClick={() => {
                        const ratio = parseDecimal(draft.ratio);
                        if (ratio === null || !(ratio > 0)) {
                          toast.error(t('uom.ratioInvalid'));
                          return;
                        }
                        if (draft.uom_type !== 'reference' && !(ratio >= 1)) {
                          toast.error(t('uom.ratioMustBeAtLeastOne'));
                          return;
                        }
                        saveLine.mutate({
                          name: draft.name,
                          uom_type: draft.uom_type,
                          ratio,
                        });
                      }}
                    >
                      {t('app.save')}
                    </Button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {!rows.length && !draft && !list.isPending && (
          <p className="text-muted-foreground p-4 text-sm">{t('uom.noUnits')}</p>
        )}
      </div>

      {canCreate && !draft && (
        <Button
          type="button"
          variant="secondary"
          className="mb-8"
          onClick={() =>
            setDraft({
              name: '',
              uom_type: rows.some((r) => r.is_reference) ? 'bigger' : 'reference',
              ratio: '1',
            })
          }
        >
          <Plus className="size-4" />
          {t('uom.addLine')}
        </Button>
      )}

      <UomConvertPanel categoryId={categoryId} />
    </>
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
        <td className="px-3 py-2 font-medium">{row.name}</td>
        <td className="text-muted-foreground px-3 py-2 text-xs">{typeLabel(row.uom_type)}</td>
        <td className="px-3 py-2 font-mono">{row.ratio}</td>
        <td className="px-3 py-2">
          <input
            type="checkbox"
            className="size-4"
            checked={row.is_active}
            disabled={!canEdit || busy}
            onChange={onToggle}
            aria-label={t('uom.active')}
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

  return (
    <tr className={tableRow}>
      <td className="px-3 py-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </td>
      <td className="px-3 py-2">
        <Select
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
      </td>
      <td className="px-3 py-2">
        <Input
          type="text"
          inputMode="decimal"
          disabled={uomType === 'reference'}
          value={ratio}
          placeholder={t('uom.ratioPlaceholder')}
          onChange={(e) => setRatio(e.target.value)}
        />
      </td>
      <td className="px-3 py-2">
        <input type="checkbox" className="size-4" checked={row.is_active} disabled readOnly />
      </td>
      <td className="px-3 py-2 text-right">
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
            {t('app.cancel')}
          </Button>
          <Button
            type="button"
            loading={busy}
            onClick={async () => {
              const n = parseDecimal(ratio);
              if (n === null || !(n > 0)) {
                toast.error(t('uom.ratioInvalid'));
                return;
              }
              if (uomType !== 'reference' && !(n >= 1)) {
                toast.error(t('uom.ratioMustBeAtLeastOne'));
                return;
              }
              await onSave({ name, uom_type: uomType, ratio: n });
              setEditing(false);
            }}
          >
            {t('app.save')}
          </Button>
        </div>
      </td>
    </tr>
  );
}
