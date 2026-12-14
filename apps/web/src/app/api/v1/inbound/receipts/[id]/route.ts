import { getReceipt, updateReceipt } from '@wms/application';
import { receiptUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** GET /api/v1/inbound/receipts/{id} */
export const GET = authed<P>(async (ctx, { id }) =>
  ok(await getReceipt(container().uow, ctx.userId, uuid.parse(id))),
);

/** PATCH /api/v1/inbound/receipts/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, receiptUpdate);
  return ok(await updateReceipt(container().uow, ctx.userId, uuid.parse(id), input));
});
