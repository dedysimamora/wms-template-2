import { addTransferLine } from '@wms/application';
import { transferLineCreate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** POST /api/v1/internal/transfers/{id}/lines */
export const POST = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, transferLineCreate);
  return ok(await addTransferLine(container().uow, ctx.userId, uuid.parse(id), input), {
    status: 201,
  });
});
