import { setTransferLineTo } from '@wms/application';
import { transferSetTo, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string; lineId: string };

/** POST /api/v1/internal/transfers/{id}/lines/{lineId}/to */
export const POST = authed<P>(async (ctx, { id, lineId }) => {
  const input = await parseBody(ctx, transferSetTo);
  return ok(
    await setTransferLineTo(
      container().uow,
      ctx.userId,
      uuid.parse(id),
      uuid.parse(lineId),
      input,
    ),
  );
});
