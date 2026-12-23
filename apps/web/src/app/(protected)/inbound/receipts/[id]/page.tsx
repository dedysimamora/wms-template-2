import { can } from '@wms/domain';
import { ReceiptDetail } from '@/features/inbound-receipts';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('inbound_receipts');

export default async function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePageAccess('inbound_receipts');
  const { id } = await params;
  return (
    <ReceiptDetail
      key={id}
      id={id}
      canEdit={can(s.permissions, 'inbound_receipts', 'edit')}
      canPutaway={can(s.permissions, 'inbound_putaway', 'view')}
    />
  );
}
