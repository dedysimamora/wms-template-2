import { can } from '@wms/domain';
import { ReceiptsFeature } from '@/features/inbound-receipts';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Receipts' };

export default async function InboundReceiptsPage() {
  const s = await requirePageAccess('inbound_receipts');
  return (
    <ReceiptsFeature
      canCreate={can(s.permissions, 'inbound_receipts', 'create')}
      canEdit={can(s.permissions, 'inbound_receipts', 'edit')}
    />
  );
}
