import { cancelDelivery, getDelivery, updateDelivery } from '@wms/application';
import { deliveryUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** GET /api/v1/outbound/picking/{id} */
export const GET = authed<P>(async (ctx, { id }) =>
  ok(await getDelivery(container().uow, ctx.userId, uuid.parse(id))),
);

/** PATCH /api/v1/outbound/picking/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, deliveryUpdate);
  return ok(await updateDelivery(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/outbound/picking/{id} — cancel */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await cancelDelivery(container().uow, ctx.userId, uuid.parse(id))),
);
