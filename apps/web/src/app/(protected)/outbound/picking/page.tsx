import { can } from '@wms/domain';
import { PickingFeature } from '@/features/outbound-picking';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('outbound_picking');

export default async function OutboundPickingPage() {
  const s = await requirePageAccess('outbound_picking');
  return (
    <PickingFeature
      canCreate={can(s.permissions, 'outbound_picking', 'create')}
      canEdit={can(s.permissions, 'outbound_picking', 'edit')}
      canDeliver={can(s.permissions, 'outbound_deliveries', 'view')}
    />
  );
}
