'use client';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { Paged } from '@/services/http';

/**
 * Dokumen yang ditunjuk URL (`?ref=`) tetap tampil walau letaknya di halaman antrean yang lain.
 * `pinned` = dokumennya bila tidak ada di halaman ini; `missing` = memang tidak ada di antrean.
 */
export function useQueueRef<T extends { ref_no: string }>(
  ref: string | null,
  queue: UseQueryResult<Paged<T[]>>,
  search: {
    queryKey: readonly unknown[];
    queryFn: () => Promise<Paged<T[]>>;
  },
): { pinned: T | undefined; missing: boolean } {
  const outside = !!ref && !!queue.data && !queue.data.data.some((r) => r.ref_no === ref);
  const found = useQuery({ ...search, enabled: outside, refetchOnMount: 'always' });
  const pinned = outside ? found.data?.data.find((r) => r.ref_no === ref) : undefined;
  return { pinned, missing: outside && found.isSuccess && !found.isFetching && !pinned };
}
