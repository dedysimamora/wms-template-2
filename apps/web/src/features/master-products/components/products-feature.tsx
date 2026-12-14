'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  PRODUCT_TRACEABILITIES,
  type ProductDto,
  type ProductListQuery,
  type ProductTraceability,
} from '@wms/contracts';
import { Hash, Layers, Plus, X, type LucideIcon } from 'lucide-react';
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

const TRACE_ICON = { BATCH: Layers, SERIAL: Hash } satisfies Partial<
  Record<ProductTraceability, LucideIcon>
>;

/** Hanya produk yang dilacak yang diberi badge; selebihnya cukup tanda hubung. */
function TraceBadge({ value, label }: { value: ProductTraceability; label: string }) {
  if (value === 'NONE')
    return (
      <span className="text-muted-foreground">
        <span aria-hidden>—</span>
        <span className="sr-only">{label}</span>
      </span>
    );
  const Icon = TRACE_ICON[value];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-info-border bg-info-bg py-0.5 pr-2 pl-1.5 text-xs font-medium whitespace-nowrap text-info-fg">
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}

function Thumb({ url }: { url: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      loading="lazy"
      className="size-10 rounded-md border border-border bg-surface-1 object-contain"
    />
  );
}

/**
 * Halaman Master Data → Products: daftar produk (filter + paging) + tombol "Tambah produk".
 * Pola: state filter lokal → query key → useQuery; form dibuka di atas tabel.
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
  const rows = list.data?.data;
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
        <section aria-labelledby="new-product" className="mb-6 border-y border-border-strong py-5">
          <h2 id="new-product" className="mb-4 text-base font-semibold tracking-tight">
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
          className="w-auto min-w-40 max-sm:min-w-0 max-sm:flex-1 max-sm:basis-36"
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
          className="w-auto min-w-44 max-sm:min-w-0 max-sm:flex-1 max-sm:basis-36"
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
          className="w-auto min-w-40 max-sm:min-w-0 max-sm:flex-1 max-sm:basis-36"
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
        rows={rows}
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
        // Tujuh kolom: di tabel sempit kode dan barcode pindah ke bawah nama, waktu dibuat disembunyikan.
        columns={[
          // Kolom gambar hanya ada bila di halaman ini memang ada gambarnya.
          ...(rows?.some((r) => r.picture_url)
            ? [
                {
                  key: 'pic',
                  header: <span className="sr-only">{t('products.picture')}</span>,
                  cell: (r: ProductDto) => r.picture_url && <Thumb url={r.picture_url} />,
                  className: 'w-14',
                },
              ]
            : []),
          {
            key: 'code',
            header: t('products.productId'),
            cell: (r) => <CodeText>{r.code}</CodeText>,
            className: 'hidden whitespace-nowrap @2xl:table-cell',
          },
          {
            key: 'name',
            header: t('products.name'),
            cell: (r) => (
              <>
                <span className="font-medium">{r.name}</span>
                {r.description && (
                  <span className="line-clamp-1 max-w-md text-xs text-muted-foreground">
                    {r.description}
                  </span>
                )}
                <div className="text-sm text-muted-foreground @2xl:hidden">
                  <CodeText>{r.code}</CodeText>
                  {r.barcode && (
                    <>
                      {' · '}
                      <CodeText>{r.barcode}</CodeText>
                    </>
                  )}
                </div>
              </>
            ),
            className: '@max-2xl:pl-0',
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
                <CodeText>{r.barcode}</CodeText>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
            className: 'hidden @2xl:table-cell',
          },
          {
            key: 'created',
            header: t('products.createdAt'),
            cell: (r) => (
              <span className="whitespace-nowrap">
                {formatDateTime(r.created_at)}
                {r.created_by && (
                  <span className="block text-xs text-muted-foreground">
                    {r.created_by.username}
                  </span>
                )}
              </span>
            ),
            className: 'hidden @4xl:table-cell',
          },
        ]}
      />
    </>
  );
}
