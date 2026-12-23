import { redirect } from 'next/navigation';
import { can } from '@wms/domain';
import { HomeFeature, WORK_QUEUES } from '@/features/home';
import { buildAuthorizedNavigation } from '@/lib/authz/navigation';
import { requireSession } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('home');

/**
 * Beranda: cukup sesi, karena halaman ini tidak memuat data sendiri. Angkanya diambil klien lewat API
 * tiap menu yang memeriksa RBAC masing-masing; di sini hanya dipilih antrean yang boleh dilihat.
 */
export default async function HomePage() {
  const s = await requireSession();
  const nav = buildAuthorizedNavigation(s.permissions);
  if (nav.length === 0) redirect('/forbidden');
  return (
    <HomeFeature
      menus={WORK_QUEUES.filter((m) => can(s.permissions, m, 'view'))}
      pages={nav.flatMap((g) => g.children ?? [g])}
    />
  );
}
