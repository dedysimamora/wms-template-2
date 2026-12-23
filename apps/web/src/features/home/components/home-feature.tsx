'use client';
import { useQueries } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { PageHeader } from '@/components/blocks/page-header';
import { Button } from '@/components/ui/button';
import type { NavItem } from '@/config/app.config';
import { cn } from '@/lib/cn';
import { WORK_SOURCES } from '../services/home';
import type { WorkQueue } from '../work-queues';

const rowLink =
  'group flex items-center gap-4 py-3 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/** Beranda: jumlah pekerjaan yang menunggu per menu. Antrean bernilai 0 diredam, bukan disembunyikan. */
export function HomeFeature({ menus, pages }: { menus: WorkQueue[]; pages: NavItem[] }) {
  const t = useTranslations();
  const counts = useQueries({
    queries: menus.map((m) => ({
      queryKey: WORK_SOURCES[m].queryKey,
      queryFn: WORK_SOURCES[m].queryFn,
      refetchOnMount: 'always' as const,
    })),
  });
  const allClear = counts.length > 0 && counts.every((c) => c.data?.meta?.total === 0);

  if (menus.length === 0)
    return (
      <>
        <PageHeader title={t('nav.home')} description={t('home.noQueues')} />
        <ul className="max-w-3xl divide-y divide-border border-y border-border">
          {pages.map((p) => (
            <li key={p.key}>
              <Link href={p.href!} className={rowLink}>
                <span className="flex-1 font-medium">{t(p.titleKey)}</span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <>
      <PageHeader
        title={t('nav.home')}
        description={t(allClear ? 'home.allClear' : 'home.description')}
      />
      <ul className="max-w-3xl divide-y divide-border border-y border-border">
        {menus.map((m, i) => {
          const q = counts[i]!;
          const total = q.data?.meta?.total;
          const idle = total === 0;
          return (
            <li key={m} className="flex items-center">
              <Link href={WORK_SOURCES[m].href} className={cn(rowLink, 'min-w-0 flex-1')}>
                <span
                  className={cn(
                    'w-10 shrink-0 text-2xl font-semibold tabular-nums',
                    !total && 'font-normal text-muted-foreground',
                  )}
                >
                  {q.isPending ? (
                    <span
                      role="status"
                      aria-label={t('app.loading')}
                      className="block h-7 w-8 animate-pulse rounded bg-surface-3"
                    />
                  ) : (
                    (total ?? '–')
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block font-medium', idle && 'text-muted-foreground')}>
                    {t(`home.${m}`)}
                  </span>
                  <span
                    className={cn(
                      'block text-sm text-muted-foreground',
                      q.isError && 'text-danger-fg',
                    )}
                  >
                    {t(q.isError ? 'home.failed' : `home.${m}Hint`)}
                  </span>
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-fast) group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              {q.isError && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ml-3"
                  onClick={() => void q.refetch()}
                >
                  {t('app.retry')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
