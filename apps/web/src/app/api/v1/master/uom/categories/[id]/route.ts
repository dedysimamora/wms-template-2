import { deleteUomCategory, updateUomCategory } from '@wms/application';
import { uomCategoryUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** PATCH /api/v1/master/uom/categories/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, uomCategoryUpdate);
  return ok(await updateUomCategory(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/master/uom/categories/{id} */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await deleteUomCategory(container().uow, ctx.userId, uuid.parse(id))),
);
