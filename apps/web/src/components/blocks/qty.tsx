'use client';
import { useLocale } from 'next-intl';
import { cn } from '@/lib/cn';
import { formatQty } from '@/lib/number';

/**
 * Jumlah + satuan. Angka tabular dan satuan berlebar minimum tetap, supaya digit di kolom rata kanan
 * sejajar walau satuannya berbeda.
 */
export function Qty({
  value,
  unit,
  className,
}: {
  value: string | number;
  unit: string;
  className?: string;
}) {
  const locale = useLocale();
  return (
    <span className={cn('tabular whitespace-nowrap', className)}>
      <span className="font-medium">{formatQty(value, locale)}</span>{' '}
      <span className="inline-block min-w-8 text-left text-muted-foreground">{unit}</span>
    </span>
  );
}
