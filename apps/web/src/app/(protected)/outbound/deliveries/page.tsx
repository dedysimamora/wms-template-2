import { can } from '@wms/domain';
import { DeliveriesFeature } from '@/features/outbound-deliveries';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Deliveries' };

export default async function OutboundDeliveriesPage() {
  const s = await requirePageAccess('outbound_deliveries');
  return (
    <DeliveriesFeature canEdit={can(s.permissions, 'outbound_deliveries', 'edit')} />
  );
}
