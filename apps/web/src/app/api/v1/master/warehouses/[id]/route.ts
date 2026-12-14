import { deleteWarehouse, updateWarehouse } from '@wms/application';
import { uuid, warehouseUpdate } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** PATCH /api/v1/master/warehouses/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, warehouseUpdate);
  return ok(await updateWarehouse(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/master/warehouses/{id} */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await deleteWarehouse(container().uow, ctx.userId, uuid.parse(id))),
);
