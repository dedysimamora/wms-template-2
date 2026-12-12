'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  PRODUCT_TRACEABILITIES,
  type ProductDto,
  type ProductListQuery,
  type ProductTraceability,
} from '@wms/contracts';
import { Barcode, Hash, ImageOff, Layers, Minus, Plus, X, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DataTable } from '@/components/blocks/data-table';
import { CodeText, PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { formatDateTime } from '@/lib/format/date';
import { fetchProducts, productKeys } from '../services/products';
import { useUomOptions } from '../services/uom';
import { ProductForm } from './product-form';

const PER_PAGE = 20;
const SORTS = ['-created_at', 'code', 'name'] as const;
type Sort = (typeof SORTS)[number];

const TRACE_ICON: Record<ProductTraceability, LucideIcon> = {
  NONE: Minus,
  BATCH: Layers,
  SERIAL: Hash,
};

/** Label traceability: teks + ikon (bukan hanya warna). */
function TraceBadge({ value, label }: { value: ProductTraceability; label: string }) {
  const Icon = TRACE_ICON[value];
  return (
    <span
      className={
        value === 'NONE'
          ? 'inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground'
          : 'inline-flex items-center gap-1 rounded-full border border-info-border bg-info-bg py-0.5 pr-2 pl-1.5 text-xs font-medium whitespace-nowrap text-info-fg'
      }
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}

function Thumb({ p }: { p: ProductDto }) {
  return p.picture_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={p.picture_url}
      alt=""
      loading="lazy"
      className="size-10 rounded-md border border-border bg-surface-1 object-contain"
    />
  ) : (
    <span className="grid size-10 place-items-center rounded-md border border-dashed border-border text-muted-foreground">
      <ImageOff className="size-4" aria-hidden />
    </span>
  );
}

/**
 * Halaman Master Data → Products: daftar produk (filter + paging) + tombol "Tambah produk".
 * Pola = sample-items: state filter lokal → query key → useQuery; form dibuka di atas tabel.
 * `canCreate` dari page.tsx (RBAC) hanya menyembunyikan tombol; penegakan tetap di server.
 */
export function ProductsFeature({ canCreate }: { canCreate: boolean }) {
  const t = useTranslations();
  const uoms = useUomOptions();
  const [q, setQ] = useState('');
  const [uom, setUom] = useState('');
  const [trace, setTrace] = useState<'' | ProductTraceability>('');
  const [sort, setSort] = useState<Sort>('-created_at');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const query: Partial<ProductListQuery> = {
    q: q || undefined,
    uom_code: uom || undefined,
    traceability: trace || undefined,
    sort,
    page,
    per_page: PER_PAGE,
  };
  const list = useQuery({
    queryKey: productKeys.list(query),
    queryFn: () => fetchProducts(query),
    placeholderData: keepPreviousData,
  });

  /** Setiap ubah filter → kembali ke halaman 1. */
  const filter =
    <V,>(set: (v: V) => void) =>
    (v: V) => {
      set(v);
      setPage(1);
    };
  const filtered = !!(q || uom || trace);
  const resetFilters = () => {
    setQ('');
    setUom('');
    setTrace('');
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title={t('nav.master_products')}
        description={t('products.description')}
        actions={
          canCreate && !creating ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {t('products.new')}
            </Button>
          ) : null
        }
      />

      {creating && (
        <section aria-labelledby="new-product">
          <h2 id="new-product" className="mb-2 text-sm font-medium">
            {t('products.newTitle')}
          </h2>
          <ProductForm onDone={() => setCreating(false)} />
        </section>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2" role="search">
        <Input
          className="max-w-xs"
          type="search"
          placeholder={t('products.searchPlaceholder')}
          aria-label={t('app.search')}
          value={q}
          onChange={(e) => filter(setQ)(e.target.value)}
        />
        <Select
          className="w-auto min-w-40"
          aria-label={t('products.uom')}
          value={uom}
          onChange={(e) => filter(setUom)(e.target.value)}
        >
          <option value="">{t('products.allUom')}</option>
          {uoms.data?.map((u) => (
            <option key={u.code} value={u.code}>
              {u.code} — {u.name}
            </option>
          ))}
        </Select>
        <Select
          className="w-auto min-w-44"
          aria-label={t('products.traceability')}
          value={trace}
          onChange={(e) => filter(setTrace)(e.target.value as typeof trace)}
        >
          <option value="">{t('products.allTrace')}</option>
          {PRODUCT_TRACEABILITIES.map((v) => (
            <option key={v} value={v}>
              {t(`products.trace.${v}`)}
            </option>
          ))}
        </Select>
        <Select
          className="w-auto min-w-40"
          aria-label={t('products.sort')}
          value={sort}
          onChange={(e) => filter(setSort)(e.target.value as Sort)}
        >
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`products.sortBy.${s}`)}
            </option>
          ))}
        </Select>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <X className="size-4" aria-hidden />
            {t('products.resetFilters')}
          </Button>
        )}
      </div>

      <DataTable<ProductDto>
        caption={t('nav.master_products')}
        rows={list.data?.data}
        loading={list.isPending}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        emptyTitle={t(filtered ? 'products.emptyFiltered' : 'products.empty')}
        rowKey={(r) => r.id}
        page={page}
        perPage={PER_PAGE}
        total={list.data?.meta?.total}
        onPage={setPage}
        columns={[
          {
            key: 'pic',
            header: <span className="sr-only">{t('products.picture')}</span>,
            cell: (r) => <Thumb p={r} />,
            className: 'w-14',
          },
          {
            key: 'code',
            header: t('products.productId'),
            cell: (r) => <CodeText>{r.code}</CodeText>,
            className: 'whitespace-nowrap',
          },
          {
            key: 'name',
            header: t('products.name'),
            cell: (r) => (
              <>
                <span className="font-medium">{r.name}</span>
                {r.description && (
                  <span className="block max-w-md truncate text-xs text-muted-foreground">
                    {r.description}
                  </span>
                )}
              </>
            ),
          },
          {
            key: 'uom',
            header: t('products.uomShort'),
            cell: (r) => <span title={r.uom.code}>{r.uom.name}</span>,
          },
          {
            key: 'trace',
            header: t('products.traceability'),
            cell: (r) => (
              <TraceBadge value={r.traceability} label={t(`products.trace.${r.traceability}`)} />
            ),
          },
          {
            key: 'barcode',
            header: t('products.barcode'),
            cell: (r) =>
              r.barcode ? (
                <span className="inline-flex items-center gap-1.5">
                  <Barcode className="size-3.5 text-muted-foreground" aria-hidden />
                  <CodeText>{r.barcode}</CodeText>
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
          {
            key: 'created',
            header: t('products.createdAt'),
            cell: (r) => (
              <span className="whitespace-nowrap">
                {formatDateTime(r.created_at)}
                <span className="block text-xs text-muted-foreground">
                  {r.created_by?.username ?? '—'}
                </span>
              </span>
            ),
          },
        ]}
      />
    </>
  );
}
