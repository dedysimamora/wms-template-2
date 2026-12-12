import { deleteUom, getUom, updateUom } from '@wms/application';
import { uomUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** GET /api/v1/master/uom/{id} */
export const GET = authed<P>(async (ctx, { id }) =>
  ok(await getUom(container().uow, ctx.userId, uuid.parse(id))),
);

/** PATCH /api/v1/master/uom/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, uomUpdate);
  return ok(await updateUom(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/master/uom/{id} */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await deleteUom(container().uow, ctx.userId, uuid.parse(id))),
);
