'use client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { parseDecimal } from '@/lib/number';
import { errorText } from '@/services/http';
import { convertUomApi, fetchUomList, uomKeys } from '../services/uom';

/** Widget konversi qty antar UOM (satu kategori). */
export function UomConvertPanel({ categoryId }: { categoryId?: string }) {
  const t = useTranslations();
  const query = {
    per_page: 200,
    page: 1,
    active: true as const,
    category_id: categoryId,
  };
  const list = useQuery({
    queryKey: uomKeys.list(query),
    queryFn: () => fetchUomList(query),
  });
  const rows = list.data?.data ?? [];
  const [qty, setQty] = useState('1');
  const [pickedFrom, setPickedFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<string | null>(null);

  // Ganti kategori → kosongkan pilihan satuan (qty tetap). Disetel saat render, bukan di effect.
  const [prevCategoryId, setPrevCategoryId] = useState(categoryId);
  if (prevCategoryId !== categoryId) {
    setPrevCategoryId(categoryId);
    setPickedFrom('');
    setTo('');
    setResult(null);
  }

  // Belum memilih satuan asal → pakai baris pertama.
  const from = pickedFrom || (rows[0]?.id ?? '');

  const run = useMutation({
    mutationFn: () => {
      const n = parseDecimal(qty);
      if (n === null) throw new Error('INVALID_QTY');
      return convertUomApi({
        qty: n,
        from_uom_id: from,
        to_uom_id: to,
      });
    },
    onSuccess: (r) => {
      setResult(`${r.qty} ${r.from.name} = ${r.result} ${r.to.name}`);
    },
    onError: (e) => {
      if (e instanceof Error && e.message === 'INVALID_QTY') {
        toast.error(t('uom.ratioInvalid'));
        return;
      }
      toast.error(errorText(t, e));
    },
  });

  const fromUom = rows.find((u) => u.id === from);
  const toOptions = rows.filter((u) => !fromUom || u.category.id === fromUom.category.id);

  return (
    <div className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div>
        <h2 className="text-sm font-semibold">{t('uom.convertTitle')}</h2>
        <p className="text-muted-foreground text-xs">{t('uom.convertHint')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Input
          type="text"
          inputMode="decimal"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          aria-label={t('uom.qty')}
          placeholder="1 atau 0,5"
        />
        <Select
          value={from}
          onChange={(e) => {
            setPickedFrom(e.target.value);
            setTo('');
            setResult(null);
          }}
        >
          <option value="">{t('uom.from')}</option>
          {rows.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">{t('uom.to')}</option>
          {toOptions.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Button
          type="button"
          disabled={!from || !to || run.isPending}
          loading={run.isPending}
          onClick={() => run.mutate()}
        >
          {t('uom.convert')}
        </Button>
      </div>
      {result && <p className="font-mono text-sm">{result}</p>}
    </div>
  );
}
