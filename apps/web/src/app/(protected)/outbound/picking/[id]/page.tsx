import { can } from '@wms/domain';
import { PickingDetail } from '@/features/outbound-picking';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('outbound_picking');

export default async function PickingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePageAccess('outbound_picking');
  const { id } = await params;
  return (
    <PickingDetail
      key={id}
      id={id}
      canEdit={can(s.permissions, 'outbound_picking', 'edit')}
      canDeliver={can(s.permissions, 'outbound_deliveries', 'view')}
    />
  );
}
