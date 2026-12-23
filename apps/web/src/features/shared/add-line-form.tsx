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

/** Baris yang masih dikirim. `DocumentAction` menunggunya, supaya dokumen tidak maju tanpa scan terakhir. */
export const ADD_LINE_KEY = ['ops', 'add-line'];

type Failure = { id: number; code: string; message: string };

/**
 * Tambah baris dokumen dengan scan/ketik barcode atau Product ID. Hanya kecocokan persis yang
 * diterima: kode yang tidak dikenal ditolak di tempat, tidak pernah diganti produk lain yang mirip.
 * Tombolnya sekunder: aksi utama halaman adalah memajukan dokumen (`DocumentAction`).
 *
 * Scan beruntun: kode langsung masuk antrean (`scope`, satu per satu) dan isian dikosongkan untuk scan
 * berikutnya. Yang gagal ditulis di bawah form sampai ditutup, karena petugas sering tidak melihat layar.
 */
export function AddLineForm({
  onAdd,
}: {
  onAdd: (line: { product_id: string; qty: number }) => Promise<unknown>;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const id = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const failureSeq = useRef(0);
  const [code, setCode] = useState('');
  const [qty, setQty] = useState('1');
  const [qtyError, setQtyError] = useState<string>();
  const [failures, setFailures] = useState<Failure[]>([]);

  // Fokus lepas (baris dihapus, area kosong diklik): ketikan atau scan berikutnya kembali ke isian kode.
  useEffect(() => {
    const refocus = (e: KeyboardEvent) => {
      const typing = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (typing && document.activeElement === document.body) codeRef.current?.focus();
    };
    document.addEventListener('keydown', refocus);
    return () => document.removeEventListener('keydown', refocus);
  }, []);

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

  const rejectQty = (message: string) => {
    setQtyError(message);
    qtyRef.current?.focus();
    qtyRef.current?.select();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (looksLikeBarcode(qty)) return rejectQty(t('ops.qtyBarcode', { qty: qty.trim() }));
    if (looksLikeThousands(qty, locale))
      return rejectQty(t('ops.qtyThousands', { qty: qty.trim(), plain: qty.replace(/\D/g, '') }));
    const n = parseDecimal(qty);
    if (n === null || n <= 0) return rejectQty(t('ops.qtyInvalid'));

    // Enter di isian qty: qty sudah benar, tinggal scan.
    codeRef.current?.focus();
    if (!code.trim()) return;
    add.mutate({ code: code.trim(), qty: n });
    setCode('');
    setQty('1'); // qty khusus satu barang tidak boleh terbawa ke barang berikutnya
  };

  return (
    <form className="mt-4 max-w-2xl space-y-2" noValidate onSubmit={submit}>
      <div className="flex flex-wrap gap-2">
        <Input
          ref={codeRef}
          className="w-40 min-w-0 flex-1 basis-40"
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t('ops.productCode')}
          aria-label={t('ops.productCode')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Input
          ref={qtyRef}
          className="w-20"
          inputMode="decimal"
          placeholder={t('ops.qty')}
          aria-label={t('ops.qty')}
          aria-invalid={!!qtyError}
          aria-describedby={`${id}-qty`}
          value={qty}
          onChange={(e) => {
            setQty(e.target.value);
            setQtyError(undefined);
          }}
        />
        {/* Tidak pernah dimatikan: tombol submit yang mati juga mematikan Enter dari scanner. */}
        <Button type="submit" variant="secondary">
          {t('ops.addLine')}
        </Button>
      </div>
      <FieldError id={`${id}-qty`} message={qtyError} />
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
                  codeRef.current?.focus();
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
