'use client';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Select } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { fetchBinOptions, locationKeys } from '@/features/master-locations/services/locations';

/** Dropdown bin STOCK aktif milik satu gudang (putaway, allocate, transfer). */
export function BinSelect({
  warehouseId,
  label,
  placeholder,
  value,
  onChange,
}: {
  warehouseId: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations('ops');
  const bins = useQuery({
    queryKey: locationKeys.bins(warehouseId),
    queryFn: () => fetchBinOptions(warehouseId),
  });
  const rows = bins.data?.data ?? [];
  // Server membatasi jumlah pilihan; yang tidak termuat disebutkan di daftar.
  const hidden = (bins.data?.meta?.total ?? rows.length) - rows.length;

  return (
    <Select
      className={cn('w-44', value && 'font-mono')}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{bins.isError ? t('binError') : placeholder}</option>
      {rows.map((b) => (
        <option key={b.id} value={b.id}>
          {b.code}
        </option>
      ))}
      {hidden > 0 && <option disabled>{t('binMore', { n: hidden })}</option>}
    </Select>
  );
}
