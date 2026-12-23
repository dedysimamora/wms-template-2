import { createReceipt, listReceipts } from '@wms/application';
import { receiptCreate, receiptListQuery } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, paged, parseBody, parseQuery } from '@/server/http';

/** GET /api/v1/inbound/receipts */
export const GET = authed(async (ctx) => {
  const q = parseQuery(ctx.req, receiptListQuery);
  return paged(await listReceipts(container().uow, ctx.userId, q), q);
});

/** POST /api/v1/inbound/receipts */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, receiptCreate);
  return ok(await createReceipt(container().uow, ctx.userId, input), { status: 201 });
});
