import { listPutawayQueue } from '@wms/application';
import { putawayListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, paged, parseQuery } from '@/server/http';

/** GET /api/v1/inbound/putaway */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, putawayListQuery);
  return paged(await listPutawayQueue(container().uow, ctx.userId, q), q);
});
