'use client';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FieldError, Input } from '@/components/ui/input';
import { findProductByCode } from '@/features/master-products/services/products';
import { looksLikeBarcode, looksLikeThousands, parseDecimal } from '@/lib/number';
import { errorText } from '@/services/http';
import {
  applyScan,
  insertedText,
  isScan,
  SCAN_IDLE_MS,
  type ScanField,
  type ScanRow,
} from './scan-rows';

/** Baris yang masih dikirim. `DocumentAction` menunggunya, supaya dokumen tidak maju tanpa scan terakhir. */
export const ADD_LINE_KEY = ['ops', 'add-line'];

type Failure = { id: number; code: string; message: string };

/**
 * Tambah baris dokumen dengan scan/ketik barcode atau Product ID. Hanya kecocokan persis yang
 * diterima: kode yang tidak dikenal ditolak di tempat, tidak pernah diganti produk lain yang mirip.
 * Tombolnya sekunder: aksi utama halaman adalah memajukan dokumen (`DocumentAction`).
 *
 * Scan beruntun tanpa Enter mengisi beberapa isian terbuka (aturannya di `scan-rows.ts`); operator
 * memeriksanya lalu menekan Enter atau tombol untuk menyimpan semuanya. Scanner yang mengirim Enter
 * sendiri tetap jalan: tiap scan langsung disimpan. Baris dikirim satu per satu (`scope`), dan yang gagal
 * ditulis di bawah form sampai ditutup, karena petugas sering tidak melihat layar.
 */
export function AddLineForm({
  onAdd,
  onUnsaved,
}: {
  onAdd: (line: { product_id: string; qty: number }) => Promise<unknown>;
  /** Jumlah isian yang belum disimpan; dokumen tidak boleh maju selama masih ada. */
  onUnsaved: (count: number) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const seq = useRef(1);
  const failureSeq = useRef(0);
  const [rows, setRows] = useState<ScanRow[]>([{ id: 0, code: '', qty: '1' }]);
  const latest = useRef(rows); // dibaca timer dan Enter, yang bisa datang sebelum render berikutnya
  const [focus, setFocus] = useState<{ id: number; field: ScanField }>();
  /** Karakter yang masuk beruntun ke satu isian, dan isinya sebelum itu. */
  const burst = useRef<{
    id: number;
    field: ScanField;
    before: string;
    start: number;
    last: number;
    timer: ReturnType<typeof setTimeout>;
  }>(undefined);
  const [failures, setFailures] = useState<Failure[]>([]);

  const update = (next: ScanRow[]) => {
    latest.current = next;
    setRows(next);
    onUnsaved(next.filter((r) => r.code.trim()).length);
  };
  const patch = (rowId: number, p: Partial<ScanRow>) =>
    update(latest.current.map((r) => (r.id === rowId ? { ...r, ...p } : r)));

  // Baris tujuan bisa baru ada setelah render, jadi fokusnya dipindah di sini.
  useEffect(() => {
    if (!focus) return;
    const el = formRef.current?.querySelector<HTMLInputElement>(
      `[data-row="${focus.id}"][data-field="${focus.field}"]`,
    );
    el?.focus();
    if (focus.field === 'qty') el?.select();
    else el?.setSelectionRange(el.value.length, el.value.length);
  }, [focus]);

  // Fokus lepas (baris dihapus, area kosong diklik): ketikan atau scan berikutnya kembali ke isian kode.
  useEffect(() => {
    const refocus = (e: KeyboardEvent) => {
      const typing = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (typing && document.activeElement === document.body)
        focusLast(formRef.current, latest.current);
    };
    document.addEventListener('keydown', refocus);
    return () => {
      document.removeEventListener('keydown', refocus);
      clearTimeout(burst.current?.timer);
    };
  }, []);

  /** Karakter berhenti masuk (atau Enter ditekan): bila itu scan, pisahkan dari isi lama. */
  const settle = () => {
    const b = burst.current;
    if (!b) return;
    clearTimeout(b.timer);
    burst.current = undefined;
    const row = latest.current.find((r) => r.id === b.id);
    // Scan yang menimpa qty terpilih: seluruh isinya adalah kode, bukan qty.
    const replaced = row && b.field === 'qty' && !b.before.includes(row.qty) ? row.qty : null;
    const text = row && (insertedText(b.before, row[b.field]) ?? replaced);
    if (!text || !isScan(text, b.last - b.start, b.field)) return;
    const restored = latest.current.map((r) => (r.id === b.id ? { ...r, [b.field]: b.before } : r));
    const next = applyScan(restored, text, seq.current++, locale);
    update(next.rows);
    setFocus({ id: next.target, field: 'code' });
  };

  const change = (row: ScanRow, field: ScanField, value: string, at: number) => {
    const current = () => latest.current.find((r) => r.id === row.id)?.[field] ?? '';
    const shown = current();
    const b = burst.current;
    if (b && (b.id !== row.id || b.field !== field || at - b.last > SCAN_IDLE_MS)) settle();
    const before = current();
    // Timer terlambat: scan sebelumnya baru dipisahkan barusan, padahal `value` masih memuatnya.
    if (before !== shown) value = before + (insertedText(shown, value) ?? '');
    clearTimeout(burst.current?.timer);
    burst.current = {
      ...(burst.current ?? { id: row.id, field, before, start: at }),
      last: at,
      timer: setTimeout(settle, SCAN_IDLE_MS),
    };
    patch(row.id, field === 'qty' ? { qty: value, error: undefined } : { code: value });
  };

  const failed = (code: string, message: string) => {
    toast.error(message);
    setFailures((list) => [...list, { id: failureSeq.current++, code, message }]);
  };

  const add = useMutation({
    mutationKey: ADD_LINE_KEY,
    scope: { id: `add-line-${id}` },
    mutationFn: async (v: { code: string; qty: number }) => {
      const product = await findProductByCode(v.code);
      if (product) await onAdd({ product_id: product.id, qty: v.qty });
      return product;
    },
    onSuccess: (product, v) => {
      if (product) toast.success(t('ops.lineAdded', { name: product.name }));
      else failed(v.code, t('ops.productNotFound', { code: v.code }));
    },
    onError: (e, v) =>
      failed(v.code, t('ops.lineFailed', { code: v.code, qty: v.qty, reason: errorText(t, e) })),
  });

  const qtyProblem = (qty: string) => {
    if (looksLikeBarcode(qty)) return t('ops.qtyBarcode', { qty: qty.trim() });
    if (looksLikeThousands(qty, locale))
      return t('ops.qtyThousands', { qty: qty.trim(), plain: qty.replace(/\D/g, '') });
    return (parseDecimal(qty) ?? 0) > 0 ? undefined : t('ops.qtyInvalid');
  };

  /** Simpan semua isian; satu qty yang salah menahan semuanya, supaya tidak tersimpan separuh. */
  const submit = (e: FormEvent) => {
    e.preventDefault();
    settle();
    const checked = latest.current.map((r) => ({ ...r, error: qtyProblem(r.qty) }));
    const wrong = checked.find((r) => r.error);
    if (wrong) {
      update(checked);
      return setFocus({ id: wrong.id, field: 'qty' });
    }
    const filled = checked.filter((r) => r.code.trim());
    // Enter di isian qty sebelum ada kode: qty sudah benar, tinggal scan.
    if (filled.length === 0) return setFocus({ id: checked[0]!.id, field: 'code' });
    for (const r of filled) add.mutate({ code: r.code.trim(), qty: parseDecimal(r.qty)! });
    // Qty khusus satu barang tidak boleh terbawa ke barang berikutnya.
    const fresh = { id: seq.current++, code: '', qty: '1' };
    update([fresh]);
    setFocus({ id: fresh.id, field: 'code' });
  };

  const removeRow = (row: ScanRow) => {
    settle();
    const rest = latest.current.filter((r) => r.id !== row.id);
    update(rest);
    setFocus({ id: rest.at(-1)!.id, field: 'code' });
  };

  // Tidak pernah dimatikan: tombol submit yang mati juga mematikan Enter dari scanner.
  const submitButton = (
    <Button type="submit" variant="secondary">
      {rows.length > 1 ? t('ops.addLines', { n: rows.length }) : t('ops.addLine')}
    </Button>
  );

  return (
    <form ref={formRef} className="mt-4 max-w-2xl space-y-2" noValidate onSubmit={submit}>
      {rows.map((r, i) => {
        const nth = rows.length > 1 ? ` ${i + 1}` : '';
        const errorId = `${id}-qty-${r.id}`;
        return (
          <div key={r.id} className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Input
                data-row={r.id}
                data-field="code"
                className="w-40 min-w-0 flex-1 basis-40"
                autoFocus={rows.length === 1}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={t('ops.productCode')}
                aria-label={t('ops.productCode') + nth}
                value={r.code}
                onChange={(e) => change(r, 'code', e.target.value, e.timeStamp)}
              />
              <Input
                data-row={r.id}
                data-field="qty"
                className="w-20"
                inputMode="decimal"
                placeholder={t('ops.qty')}
                aria-label={t('ops.qty') + nth}
                aria-invalid={!!r.error}
                aria-describedby={errorId}
                value={r.qty}
                onChange={(e) => change(r, 'qty', e.target.value, e.timeStamp)}
              />
              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('ops.removeScan', { code: r.code })}
                  onClick={() => removeRow(r)}
                >
                  <X aria-hidden />
                </Button>
              )}
              {rows.length === 1 && submitButton}
            </div>
            <FieldError id={errorId} message={r.error} />
          </div>
        );
      })}
      {rows.length > 1 && submitButton}
      {failures.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {failures.map((f) => (
            <li key={f.id} className="flex items-center gap-2 py-1 text-sm text-danger-fg">
              <span className="min-w-0 flex-1 break-words">{f.message}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('ops.dismissFailed', { code: f.code })}
                onClick={() => {
                  setFailures((list) => list.filter((x) => x.id !== f.id));
                  focusLast(formRef.current, latest.current);
                }}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function focusLast(form: HTMLFormElement | null, rows: ScanRow[]) {
  form
    ?.querySelector<HTMLInputElement>(`[data-row="${rows.at(-1)!.id}"][data-field="code"]`)
    ?.focus();
}
