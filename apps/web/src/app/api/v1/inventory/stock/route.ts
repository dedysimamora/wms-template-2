import { listStock } from '@wms/application';
import { stockListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, paged, parseQuery } from '@/server/http';

/** GET /api/v1/inventory/stock */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, stockListQuery);
  return paged(await listStock(container().uow, ctx.userId, q), q);
});
