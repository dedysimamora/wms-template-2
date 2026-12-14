import { addDeliveryLine } from '@wms/application';
import { deliveryLineCreate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** POST /api/v1/outbound/picking/{id}/lines */
export const POST = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, deliveryLineCreate);
  return ok(await addDeliveryLine(container().uow, ctx.userId, uuid.parse(id), input), {
    status: 201,
  });
});
