import { listDeliveryQueue } from '@wms/application';
import { deliveryQueueQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, paged, parseQuery } from '@/server/http';

/** GET /api/v1/outbound/deliveries */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, deliveryQueueQuery);
  return paged(await listDeliveryQueue(container().uow, ctx.userId, q), q);
});
