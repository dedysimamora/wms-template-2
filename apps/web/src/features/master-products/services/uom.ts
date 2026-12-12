'use client';
import { useQuery } from '@tanstack/react-query';
import { fetchUomOptions, uomKeys } from '@/features/master-uom/services/uom';

/** Opsi UOM untuk dropdown produk — dari GET /api/v1/master/uom?options=true. */
export type UomOption = { code: string; name: string };

export function useUomOptions() {
  return useQuery({
    queryKey: uomKeys.options,
    queryFn: fetchUomOptions,
    staleTime: 60_000,
  });
}
