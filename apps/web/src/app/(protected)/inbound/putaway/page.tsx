import { can } from '@wms/domain';
import { PutawayFeature } from '@/features/inbound-putaway';
import { requirePageAccess } from '@/server/guards';

export const metadata = { title: 'Putaway' };

export default async function InboundPutawayPage() {
  const s = await requirePageAccess('inbound_putaway');
  return <PutawayFeature canEdit={can(s.permissions, 'inbound_putaway', 'edit')} />;
}
