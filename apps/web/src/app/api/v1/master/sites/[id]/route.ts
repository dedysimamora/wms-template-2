import { deleteSite, getSite, updateSite } from '@wms/application';
import { siteUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** GET /api/v1/master/sites/{id} */
export const GET = authed<P>(async (ctx, { id }) =>
  ok(await getSite(container().uow, ctx.userId, uuid.parse(id))),
);

/** PATCH /api/v1/master/sites/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, siteUpdate);
  return ok(await updateSite(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/master/sites/{id} */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await deleteSite(container().uow, ctx.userId, uuid.parse(id))),
);
