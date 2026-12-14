import { setTransferLineFrom } from '@wms/application';
import { transferSetFrom, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string; lineId: string };

/** POST /api/v1/internal/transfers/{id}/lines/{lineId}/from */
export const POST = authed<P>(async (ctx, { id, lineId }) => {
  const input = await parseBody(ctx, transferSetFrom);
  return ok(
    await setTransferLineFrom(
      container().uow,
      ctx.userId,
      uuid.parse(id),
      uuid.parse(lineId),
      input,
    ),
  );
});
