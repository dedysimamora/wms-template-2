'use client';
import { useIsMutating, type UseQueryResult } from '@tanstack/react-query';
import type { OperationStatus } from '@wms/contracts';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { ErrorState, Pager } from '@/components/blocks/data-table';
import { CodeText, EmptyState } from '@/components/blocks/page-header';
import { StatusBadge } from '@/components/blocks/status-badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import type { Paged } from '@/services/http';
import { ADD_LINE_KEY } from './add-line-form';

function Loading({ rows }: { rows: number }) {
  const t = useTranslations('app');
  return (
    <div role="status" aria-label={t('loading')} className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-md bg-surface-2" />
      ))}
    </div>
  );
}

/**
 * Antrean dokumen (putaway, deliveries), isinya `QueueItem`. Memuat, gagal, dan kosong ditampilkan berbeda: "antrean kosong"
 * hanya muncul bila server memang menjawab kosong.
 */
export function QueueList<T>({
  query,
  emptyTitle,
  page,
  perPage,
  onPage,
  pinned,
  missingRef,
  children,
}: {
  query: UseQueryResult<Paged<T[]>>;
  emptyTitle: string;
  page: number;
  perPage: number;
  onPage: (p: number) => void;
  /** Dari `useQueueRef`: dokumen yang dituju tetapi ada di halaman lain, atau nomornya bila tidak ada. */
  pinned?: T;
  missingRef?: string | null;
  children: (row: T) => ReactNode;
}) {
  const t = useTranslations('ops');
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const rows = query.data?.data ?? [];
  const total = query.data?.meta?.total ?? rows.length;
  // rows kosong tetapi total > 0 = sedang pindah ke halaman yang masih ada (useClampPage).
  if (query.isPending || (rows.length === 0 && total > 0)) return <Loading rows={3} />;
  const notice = missingRef && (
    <p role="status" className="mb-3 text-sm text-muted-foreground">
      {t('notInQueue', { ref: missingRef })}
    </p>
  );
  if (rows.length === 0)
    return (
      <>
        {notice}
        <EmptyState title={emptyTitle} />
      </>
    );
  return (
    <>
      {notice}
      <div className="divide-y divide-border border-y border-border">
        {pinned && children(pinned)}
        {rows.map(children)}
      </div>
      {total > perPage && (
        <div className="mt-3">
          <Pager page={page} perPage={perPage} total={total} onPage={onPage} />
        </div>
      )}
    </>
  );
}

/** Satu dokumen di antrean; isinya (baris dan aksi) tampil saat dibuka. */
export function QueueItem({
  doc,
  open,
  onToggle,
  children,
}: {
  doc: { ref_no: string; warehouse: { code: string }; lines: unknown[] };
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('ops');
  return (
    <div className="py-1">
      <button
        type="button"
        aria-expanded={open}
        className="flex min-h-(--touch-min) w-full items-center gap-3 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={onToggle}
      >
        <span className="font-medium">
          <CodeText>{doc.ref_no}</CodeText>
        </span>
        <span className="text-sm text-muted-foreground">
          <CodeText>{doc.warehouse.code}</CodeText>
        </span>
        <span className="ml-auto text-sm text-muted-foreground">
          {t('lineCount', { n: doc.lines.length })}
        </span>
        <ChevronRight
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-fast)',
            open && 'rotate-90',
          )}
          aria-hidden
        />
      </button>
      {open && <div className="pt-1 pb-4">{children}</div>}
    </div>
  );
}

/** Daftar sedang disaring ke DRAFT (dari Beranda): selalu disebutkan, dan bisa dilepas. */
export function DraftOnlyNote({ onClear }: { onClear: () => void }) {
  const t = useTranslations('ops');
  return (
    <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      {t('draftOnly')}
      <Button type="button" variant="ghost" size="sm" onClick={onClear}>
        {t('showAll')}
      </Button>
    </p>
  );
}

/** Panel detail dokumen: petunjuk bila belum memilih, memuat, gagal, atau isi dokumennya. */
export function DetailPanel<T>({
  query,
  selected,
  hint,
  children,
}: {
  query: UseQueryResult<T>;
  selected: boolean;
  hint: string;
  children: (doc: T) => ReactNode;
}) {
  if (selected && query.error)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <div className="border-t border-border pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      {!selected ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : query.data === undefined ? (
        <Loading rows={2} />
      ) : (
        children(query.data)
      )}
    </div>
  );
}

/**
 * Aksi utama dokumen (submit, siap kirim, konfirmasi): satu-satunya tombol hijau di panel detail.
 * `blocked` = alasan belum bisa dijalankan, ditulis di samping tombol yang mati.
 */
export function DocumentAction({
  label,
  blocked,
  pending,
  onClick,
}: {
  label: string;
  blocked?: string | false;
  pending: boolean;
  onClick: () => void;
}) {
  const id = useId();
  const adding = useIsMutating({ mutationKey: ADD_LINE_KEY }) > 0; // scan terakhir belum tersimpan
  return (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
      {blocked && (
        <p id={id} className="min-w-0 flex-1 basis-40 text-sm text-muted-foreground">
          {blocked}
        </p>
      )}
      <Button
        type="button"
        disabled={!!blocked}
        loading={pending || adding}
        aria-describedby={blocked ? id : undefined}
        onClick={onClick}
      >
        {label}
      </Button>
    </div>
  );
}

/** Status dokumen dengan teks bahasa user. */
export function DocumentStatus({ status }: { status: OperationStatus }) {
  const t = useTranslations('status');
  return <StatusBadge status={status} label={t(status)} />;
}

/** Judul panel detail: nomor dokumen, gudang, status. */
export function DocumentTitle({
  doc,
}: {
  doc: { ref_no: string; status: OperationStatus; warehouse: { code: string; name: string } };
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">
          <CodeText>{doc.ref_no}</CodeText>
        </h2>
        <p className="text-sm text-muted-foreground">
          <CodeText>{doc.warehouse.code}</CodeText> · {doc.warehouse.name}
        </p>
      </div>
      <DocumentStatus status={doc.status} />
    </header>
  );
}

type Bin = { code: string } | null;

/** Arah barang. Satu sisi saja: "dari A" / "ke B"; dua sisi: "A → B", `null` = belum ditentukan. */
export function LineRoute({ from, to }: { from?: Bin; to?: Bin }) {
  const t = useTranslations('ops');
  const name = (b: Bin) => (b ? <CodeText>{b.code}</CodeText> : t('binUnset'));
  return (
    <span className="text-muted-foreground">
      {from === undefined ? `${t('toBin')} ` : to === undefined ? `${t('fromBin')} ` : null}
      {from !== undefined && name(from)}
      {from !== undefined && to !== undefined && ' → '}
      {to !== undefined && name(to)}
    </span>
  );
}

/** Identitas barang di baris dokumen: nama dulu, lalu kode (dan LPN), supaya bisa dicek dengan mata. */
export function LineProduct({
  product,
  hu,
}: {
  product: { code: string; name: string };
  hu?: { code: string } | null;
}) {
  return (
    <div className="min-w-0">
      <div className="font-medium">{product.name}</div>
      <div className="text-sm text-muted-foreground">
        <CodeText>{product.code}</CodeText>
        {hu && (
          <>
            {' · '}
            <CodeText>{hu.code}</CodeText>
          </>
        )}
      </div>
    </div>
  );
}
