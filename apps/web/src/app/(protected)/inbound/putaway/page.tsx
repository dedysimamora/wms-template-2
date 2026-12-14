import { can } from '@wms/domain';
import { PutawayFeature } from '@/features/inbound-putaway';
import { requirePageAccess } from '@/server/guards';
import { pageTitle } from '@/server/page-title';

export const generateMetadata = pageTitle('inbound_putaway');

export default async function InboundPutawayPage() {
  const s = await requirePageAccess('inbound_putaway');
  return <PutawayFeature canEdit={can(s.permissions, 'inbound_putaway', 'edit')} />;
}
