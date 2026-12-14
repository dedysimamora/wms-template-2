'use client';
import { useTranslations } from 'next-intl';
import { useId, type FormHTMLAttributes, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/input';
import { cn } from '@/lib/cn';

/**
 * Form tambah data. Satu pola untuk semua halaman: tombol "… baru" di kanan atas `PageHeader` membuka
 * panel ini di atas tabel, ditutup dengan `FormActions`.
 */
export function FormPanel({
  className,
  title,
  children,
  ...props
}: Omit<FormHTMLAttributes<HTMLFormElement>, 'title'> & { title: string }) {
  const id = useId();
  return (
    <form
      aria-labelledby={id}
      className={cn('mb-6 grid gap-4 border-y border-border-strong py-5 md:grid-cols-4', className)}
      {...props}
    >
      <h2 id={id} className="text-base font-semibold tracking-tight md:col-span-4">
        {title}
      </h2>
      {children}
    </form>
  );
}

/** Kaki `FormPanel`: batal + simpan, rata kanan. */
export function FormActions({
  onCancel,
  cancelLabel,
  submitLabel,
  pending,
  disabled,
}: {
  onCancel: () => void;
  cancelLabel?: string;
  submitLabel?: string;
  pending: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations('app');
  return (
    <div className="flex justify-end gap-2 md:col-span-4">
      <Button type="button" variant="secondary" onClick={onCancel}>
        {cancelLabel ?? t('cancel')}
      </Button>
      <Button type="submit" loading={pending} disabled={disabled}>
        {submitLabel ?? t('save')}
      </Button>
    </div>
  );
}

export function Field({
  id,
  label,
  children,
  className,
}: {
  id: string;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8 md:mb-10">
      <h2 className="mb-3 text-base font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** Daftar definisi ringkas (label: nilai) untuk panel detail. */
export function Facts({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
