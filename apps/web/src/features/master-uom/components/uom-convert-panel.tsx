'use client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { parseDecimal } from '@/lib/number';
import { Field } from '@/features/shared/panel';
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
    <div className="space-y-4 border-t border-border-strong pt-5">
      <div>
        <h2 className="text-base font-semibold tracking-tight">{t('uom.convertTitle')}</h2>
        <p className="text-muted-foreground text-sm">{t('uom.convertHint')}</p>
      </div>
      <form
        className="grid items-end gap-3 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          run.mutate();
        }}
      >
        <Field id="conv-qty" label={t('uom.qty')}>
          <Input
            id="conv-qty"
            type="text"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </Field>
        <Field id="conv-from" label={t('uom.from')}>
          <Select
            id="conv-from"
            value={from}
            onChange={(e) => {
              setPickedFrom(e.target.value);
              setTo('');
              setResult(null);
            }}
          >
            {rows.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="conv-to" label={t('uom.to')}>
          <Select id="conv-to" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">{t('uom.chooseUnit')}</option>
            {toOptions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" variant="secondary" disabled={!from || !to} loading={run.isPending}>
          {t('uom.convert')}
        </Button>
      </form>
      {result && <p className="font-mono text-sm">{result}</p>}
    </div>
  );
}
