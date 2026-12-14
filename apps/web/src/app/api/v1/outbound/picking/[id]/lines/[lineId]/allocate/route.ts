import { allocateDeliveryLine } from '@wms/application';
import { deliveryAllocate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string; lineId: string };

/** POST /api/v1/outbound/picking/{id}/lines/{lineId}/allocate */
export const POST = authed<P>(async (ctx, { id, lineId }) => {
  const input = await parseBody(ctx, deliveryAllocate);
  return ok(
    await allocateDeliveryLine(
      container().uow,
      ctx.userId,
      uuid.parse(id),
      uuid.parse(lineId),
      input,
    ),
  );
});
