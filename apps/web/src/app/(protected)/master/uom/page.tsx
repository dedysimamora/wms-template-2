import { can } from '@wms/domain';
import { UomFeature } from '@/features/master-uom';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Units of Measure' };

export default async function MasterUomPage() {
  const s = await requirePageAccess('master_uom');
  return (
    <UomFeature
      canCreate={can(s.permissions, 'master_uom', 'create')}
      canEdit={can(s.permissions, 'master_uom', 'edit')}
      canDelete={can(s.permissions, 'master_uom', 'delete')}
    />
  );
}
