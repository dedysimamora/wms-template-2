import { can } from '@wms/domain';
import { TransfersFeature } from '@/features/internal-transfers';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Transfers' };

export default async function InternalTransfersPage() {
  const s = await requirePageAccess('internal_transfers');
  return (
    <TransfersFeature
      canCreate={can(s.permissions, 'internal_transfers', 'create')}
      canEdit={can(s.permissions, 'internal_transfers', 'edit')}
    />
  );
}
