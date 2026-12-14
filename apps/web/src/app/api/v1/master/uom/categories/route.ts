import { createUomCategory, listUomCategories } from '@wms/application';
import { uomCategoryCreate } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

/** GET /api/v1/master/uom/categories */
export const GET = authed(async (ctx) => {
  return ok(await listUomCategories(container().uow, ctx.userId));
});

/** POST /api/v1/master/uom/categories */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, uomCategoryCreate);
  return ok(await createUomCategory(container().uow, ctx.userId, input), { status: 201 });
});
