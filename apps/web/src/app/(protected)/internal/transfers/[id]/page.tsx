import { can } from '@wms/domain';
import { TransferDetail } from '@/features/internal-transfers';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('internal_transfers');

export default async function TransferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePageAccess('internal_transfers');
  const { id } = await params;
  return (
    <TransferDetail key={id} id={id} canEdit={can(s.permissions, 'internal_transfers', 'edit')} />
  );
}
