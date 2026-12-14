import { can } from '@wms/domain';
import { SitesFeature } from '@/features/master-sites';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('master_sites');

export default async function MasterSitesPage() {
  const s = await requirePageAccess('master_sites');
  return (
    <SitesFeature
      canCreate={can(s.permissions, 'master_sites', 'create')}
      canEdit={can(s.permissions, 'master_sites', 'edit')}
      canDelete={can(s.permissions, 'master_sites', 'delete')}
    />
  );
}
