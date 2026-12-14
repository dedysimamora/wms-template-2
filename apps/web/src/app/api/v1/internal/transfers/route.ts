import { createTransfer, listTransfers } from '@wms/application';
import { transferCreate, transferListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, paged, parseBody, parseQuery } from '@/server/http';

/** GET /api/v1/internal/transfers */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, transferListQuery);
  return paged(await listTransfers(container().uow, ctx.userId, q), q);
});

/** POST /api/v1/internal/transfers */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, transferCreate);
  return ok(await createTransfer(container().uow, ctx.userId, input), { status: 201 });
});
