import { cancelTransfer, getTransfer, updateTransfer } from '@wms/application';
import { transferUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** GET /api/v1/internal/transfers/{id} */
export const GET = authed<P>(async (ctx, { id }) =>
  ok(await getTransfer(container().uow, ctx.userId, uuid.parse(id))),
);

/** PATCH /api/v1/internal/transfers/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, transferUpdate);
  return ok(await updateTransfer(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/internal/transfers/{id} — cancel */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await cancelTransfer(container().uow, ctx.userId, uuid.parse(id))),
);
