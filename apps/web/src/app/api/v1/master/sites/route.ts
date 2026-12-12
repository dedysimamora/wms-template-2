import { createSite, listSites } from '@wms/application';
import { siteCreate } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

/** GET /api/v1/master/sites */
export const GET = authed(async (ctx) => ok(await listSites(container().uow, ctx.userId)));

/** POST /api/v1/master/sites */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, siteCreate);
  return ok(await createSite(container().uow, ctx.userId, input), { status: 201 });
});
