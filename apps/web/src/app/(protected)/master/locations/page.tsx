import { can } from '@wms/domain';
import { LocationsFeature } from '@/features/master-locations';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('master_locations');

export default async function MasterLocationsPage() {
  const s = await requirePageAccess('master_locations');
  return (
    <LocationsFeature
      canCreate={can(s.permissions, 'master_locations', 'create')}
      canEdit={can(s.permissions, 'master_locations', 'edit')}
      canDelete={can(s.permissions, 'master_locations', 'delete')}
    />
  );
}
