import { can } from '@wms/domain';
import { DeliveriesFeature } from '@/features/outbound-deliveries';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('outbound_deliveries');

export default async function OutboundDeliveriesPage() {
  const s = await requirePageAccess('outbound_deliveries');
  return <DeliveriesFeature canEdit={can(s.permissions, 'outbound_deliveries', 'edit')} />;
}
