import { can } from '@wms/domain';
import { PickingFeature } from '@/features/outbound-picking';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Picking' };

export default async function OutboundPickingPage() {
  const s = await requirePageAccess('outbound_picking');
  return (
    <PickingFeature
      canCreate={can(s.permissions, 'outbound_picking', 'create')}
      canEdit={can(s.permissions, 'outbound_picking', 'edit')}
    />
  );
}
