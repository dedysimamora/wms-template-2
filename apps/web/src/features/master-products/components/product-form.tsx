'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PRODUCT_TRACEABILITIES, productCreate, type ProductCreate } from '@wms/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FieldError, Input, Label, Textarea } from '@/components/ui/input';
import { Field } from '@/features/shared/panel';
import { cn } from '@/lib/cn';
import { errorText } from '@/services/http';
import { createProductApi, productKeys } from '../services/products';
import { PictureInput } from './picture-input';
import { UomSelect } from './uom-select';

const EMPTY: ProductCreate = {
  name: '',
  description: '',
  uom_code: '',
  traceability: 'NONE',
  barcode: '',
};

/**
 * Form input produk baru (dibuka dari tombol "Tambah produk" di halaman daftar). Field teks divalidasi schema zod yang SAMA dengan server
 * (@wms/contracts `productCreate`); gambar dikelola terpisah (state File) lalu dikirim multipart.
 * Product ID tidak diinput — ditampilkan "Otomatis" dan dibuat DB saat simpan.
 */
export function ProductForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations();
  const qc = useQueryClient();
  const [picture, setPicture] = useState<File | null>(null);
  const { register, handleSubmit, formState, control } = useForm<ProductCreate>({
    resolver: zodResolver(productCreate),
    defaultValues: EMPTY,
  });
  const save = useMutation({
    mutationFn: (v: ProductCreate) => createProductApi(v, picture),
    onSuccess: (p) => {
      toast.success(t('products.created', { code: p.code }));
      void qc.invalidateQueries({ queryKey: productKeys.all }); // daftar dimuat ulang
      onDone();
    },
    onError: (e) => toast.error(errorText(t, e)),
  });
  const err = formState.errors;
  const trace = useWatch({ control, name: 'traceability' });
  const optional = (label: string) => (
    <>
      {label} <span className="font-normal text-muted-foreground">({t('products.optional')})</span>
    </>
  );

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="grid gap-6 md:grid-cols-[minmax(0,1fr)_14rem]"
    >
      <div className="grid content-start gap-4 sm:grid-cols-2">
        <Field id="p-id" label={t('products.productId')}>
          <Input
            id="p-id"
            readOnly
            aria-readonly
            tabIndex={-1}
            value={t('products.autoId')}
            className="font-mono text-muted-foreground"
          />
        </Field>
        <Field id="p-uom" label={t('products.uom')}>
          <UomSelect
            id="p-uom"
            aria-invalid={!!err.uom_code}
            aria-describedby="p-uom-e"
            {...register('uom_code')}
          />
          <FieldError id="p-uom-e" message={err.uom_code?.message} />
        </Field>

        <Field id="p-name" label={t('products.name')} className="sm:col-span-2">
          <Input
            id="p-name"
            placeholder={t('products.namePlaceholder')}
            aria-invalid={!!err.name}
            aria-describedby="p-name-e"
            {...register('name')}
          />
          <FieldError id="p-name-e" message={err.name?.message} />
        </Field>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="p-desc">{optional(t('products.descriptionLabel'))}</Label>
          <Textarea
            id="p-desc"
            rows={3}
            placeholder={t('products.descriptionPlaceholder')}
            aria-invalid={!!err.description}
            aria-describedby="p-desc-e"
            {...register('description')}
          />
          <FieldError id="p-desc-e" message={err.description?.message} />
        </div>

        <fieldset className="space-y-1.5 sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">{t('products.traceability')}</legend>
          <div className="grid gap-2 xl:grid-cols-3">
            {PRODUCT_TRACEABILITIES.map((v) => (
              <label
                key={v}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface-1 p-3 text-sm transition-colors hover:border-border-strong has-focus-visible:ring-[3px] has-focus-visible:ring-ring/25',
                  trace === v && 'border-primary ring-1 ring-primary',
                )}
              >
                <input type="radio" value={v} className="mt-0.5" {...register('traceability')} />
                <span>
                  <span className="block font-medium">{t(`products.trace.${v}`)}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t(`products.traceHint.${v}`)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="p-barcode">{optional(t('products.barcode'))}</Label>
          <Input
            id="p-barcode"
            className="font-mono"
            autoComplete="off"
            placeholder={t('products.barcodePlaceholder')}
            aria-invalid={!!err.barcode}
            aria-describedby="p-barcode-e"
            {...register('barcode')}
          />
          <FieldError id="p-barcode-e" message={err.barcode?.message} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="p-picture">{optional(t('products.picture'))}</Label>
        <PictureInput id="p-picture" value={picture} onChange={setPicture} />
      </div>

      <div className="flex justify-end gap-2 md:col-span-2">
        <Button type="button" variant="secondary" onClick={onDone} disabled={save.isPending}>
          {t('app.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {t('products.submit')}
        </Button>
      </div>
    </form>
  );
}
