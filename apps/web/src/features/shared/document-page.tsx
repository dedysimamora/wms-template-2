'use client';
import type { UseQueryResult } from '@tanstack/react-query';
import type { OperationStatus, OpLineStatus } from '@wms/contracts';
import { ArrowLeft } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { DataTable, ErrorState, NarrowLine, type Column } from '@/components/blocks/data-table';
import { CodeText } from '@/components/blocks/page-header';
import { Qty } from '@/components/blocks/qty';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format/date';
import { formatQty } from '@/lib/number';
import { BinSelect } from './bin-select';
import { DocumentStatus, LineProduct, LineRoute, Loading } from './operation-states';
import { listSearch } from './use-document-list';

type Doc = {
  ref_no: string;
  status: OperationStatus;
  warehouse: { code: string; name: string };
  operation_type: { name: string };
};

type InfoItem = { label: string; value: ReactNode };

/** Satu kolom keterangan: label di kiri, isi di kanan. Yang belum ada ditulis "—". */
function InfoList({ items }: { items: InfoItem[] }) {
  return (
    <dl className="space-y-2.5">
      {items.map((i) => (
        <div key={i.label} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4">
          <dt className="font-medium">{i.label}</dt>
          <dd className="break-words">{i.value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Halaman detail dokumen (receipt, picking, transfer): tombol kembali ke tabel, nomor dokumen besar,
 * keterangan dua kolom (pihak & tempat, lalu tanggal), lalu isinya. Tombol kembali selalu ada, juga saat dokumen gagal dimuat.
 */
export function DocumentPage<T extends Doc>({
  query,
  listPath,
  partner,
  dates,
  children,
}: {
  query: UseQueryResult<T>;
  listPath: string;
  /** Supplier atau customer; tidak diisi untuk dokumen tanpa pihak luar. */
  partner?: (doc: T) => { label: string; value: string | undefined };
  dates: (doc: T) => Array<{ label: string; at: string | null }>;
  children: (doc: T) => ReactNode;
}) {
  const t = useTranslations('ops');
  const search = listSearch(new URLSearchParams(useSearchParams()));
  const doc = query.data;
  return (
    <>
      <Link
        href={`${listPath}${search}`}
        className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mb-5' })}
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('backToList')}
      </Link>
      {query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : doc === undefined ? (
        <Loading rows={3} />
      ) : (
        <>
          <header className="mb-8">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="text-2xl font-semibold tracking-tight break-words md:text-3xl">
                {doc.ref_no}
              </h1>
              <DocumentStatus status={doc.status} />
            </div>
            <div className="mt-5 grid gap-x-12 gap-y-2.5 text-sm lg:grid-cols-2">
              <InfoList
                items={[
                  ...(partner ? [partner(doc)] : []),
                  { label: t('operationType'), value: doc.operation_type.name },
                  {
                    label: t('warehouse'),
                    value: (
                      <>
                        <CodeText>{doc.warehouse.code}</CodeText> · {doc.warehouse.name}
                      </>
                    ),
                  },
                ]}
              />
              <InfoList
                items={dates(doc).map((d) => ({
                  label: d.label,
                  value: d.at && formatDateTime(d.at),
                }))}
              />
            </div>
          </header>
          {children(doc)}
        </>
      )}
    </>
  );
}

type Bin = { code: string } | null;
type Line = {
  id: string;
  product: { code: string; name: string };
  qty: string;
  uom: { code: string };
  hu: { code: string } | null;
  status: OpLineStatus;
  from_location?: Bin;
  to_location?: Bin;
};

/**
 * Tabel baris dokumen selebar halaman: qty yang diminta, qty yang sudah selesai, lalu satuannya. Di layar
 * sempit LPN dan bin pindah ke bawah nama barang, qty selesai dan satuan ke kolom permintaan.
 * `lineForm` = isian yang masih kurang di satu baris (pilih bin), tampil tepat di bawah baris itu.
 */
export function DocumentLines<L extends Line>({
  lines,
  showFrom,
  showTo,
  onDelete,
  deleting,
  lineForm,
}: {
  lines: L[];
  showFrom?: boolean;
  showTo?: boolean;
  /** Tidak diisi = baris tidak bisa dihapus. */
  onDelete?: (line: L) => void;
  deleting?: boolean;
  lineForm?: (line: L) => ReactNode | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  // Konfirmasi selalu menyelesaikan baris sepenuhnya; belum ada penerimaan/pengiriman sebagian.
  const done = (l: L) => (l.status === 'DONE' ? l.qty : 0);
  const hasLpn = lines.some((l) => l.hu);
  const wide = 'hidden @xl:table-cell';
  const bin = (b: Bin | undefined) =>
    b ? (
      <CodeText>{b.code}</CodeText>
    ) : (
      <span className="text-muted-foreground">{t('ops.binUnset')}</span>
    );
  const columns: Column<L>[] = [
    {
      key: 'product',
      header: t('ops.product'),
      cell: (l) => (
        <>
          <LineProduct product={l.product} />
          {l.hu && (
            <NarrowLine>
              <CodeText>{l.hu.code}</CodeText>
            </NarrowLine>
          )}
          {((showFrom && l.from_location) || (showTo && l.to_location)) && (
            <NarrowLine>
              <LineRoute
                from={showFrom ? (l.from_location ?? null) : undefined}
                to={showTo ? (l.to_location ?? null) : undefined}
              />
            </NarrowLine>
          )}
        </>
      ),
    },
  ];
  if (hasLpn)
    columns.push({
      key: 'lpn',
      header: t('ops.lpn'),
      cell: (l) => (l.hu ? <CodeText>{l.hu.code}</CodeText> : '—'),
      className: wide,
    });
  if (showFrom)
    columns.push({
      key: 'from',
      header: t('ops.sourceBin'),
      cell: (l) => bin(l.from_location),
      className: wide,
    });
  if (showTo)
    columns.push({
      key: 'to',
      header: t('ops.destBin'),
      cell: (l) => bin(l.to_location),
      className: wide,
    });
  columns.push(
    {
      key: 'demand',
      header: t('ops.demand'),
      cell: (l) => (
        <>
          <span className="tabular hidden @xl:inline">{formatQty(l.qty, locale)}</span>
          <Qty className="@xl:hidden" value={l.qty} unit={l.uom.code} />
          <NarrowLine>
            {t('ops.done')} <span className="tabular">{formatQty(done(l), locale)}</span>
          </NarrowLine>
        </>
      ),
      className: 'text-right',
    },
    {
      key: 'done',
      header: t('ops.done'),
      cell: (l) => <span className="tabular">{formatQty(done(l), locale)}</span>,
      className: cn(wide, 'text-right'),
    },
    { key: 'unit', header: t('ops.unit'), cell: (l) => l.uom.code, className: wide },
  );
  if (onDelete)
    columns.push({
      key: 'delete',
      header: <span className="sr-only">{t('app.actions')}</span>,
      cell: (l) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={deleting}
          onClick={() => onDelete(l)}
        >
          {t('app.delete')}
        </Button>
      ),
      className: 'w-px text-right',
    });
  return (
    <DataTable<L>
      caption={t('ops.lines')}
      rows={lines}
      rowKey={(l) => l.id}
      emptyTitle={t('ops.noLines')}
      columns={columns}
      expanded={lineForm}
      className={cn(
        'border-y border-border [&_th]:text-sm [&_th]:font-semibold [&_th]:text-foreground',
        '[&_:is(td,th):not([colspan]):first-child]:pl-3 [&_:is(td,th):not([colspan]):last-child]:pr-3',
        // Selang-seling hanya bila tidak ada baris isian bin, yang sudah punya latar sendiri.
        !lines.some((l) => lineForm?.(l)) && '[&_tbody>tr:nth-child(even)]:bg-surface-2/50',
      )}
    />
  );
}

/** Pilih satu bin lalu simpan. */
export function BinForm({
  warehouseId,
  label,
  placeholder,
  saveLabel,
  pending,
  onSave,
}: {
  warehouseId: string;
  label: string;
  placeholder: string;
  saveLabel: string;
  pending: boolean;
  onSave: (locationId: string) => void;
}) {
  const [binId, setBinId] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <BinSelect
        warehouseId={warehouseId}
        label={label}
        placeholder={placeholder}
        value={binId}
        onChange={setBinId}
      />
      <Button
        type="button"
        variant="secondary"
        disabled={!binId || pending}
        onClick={() => onSave(binId)}
      >
        {saveLabel}
      </Button>
    </div>
  );
}
