import { createDelivery, listDeliveries } from '@wms/application';
import { deliveryCreate, deliveryListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, paged, parseBody, parseQuery } from '@/server/http';

/** GET /api/v1/outbound/picking */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, deliveryListQuery);
  return paged(await listDeliveries(container().uow, ctx.userId, q), q);
});

/** POST /api/v1/outbound/picking */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, deliveryCreate);
  return ok(await createDelivery(container().uow, ctx.userId, input), { status: 201 });
});
