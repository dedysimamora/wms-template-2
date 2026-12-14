import { addReceiptLine } from '@wms/application';
import { receiptLineCreate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** POST /api/v1/inbound/receipts/{id}/lines */
export const POST = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, receiptLineCreate);
  return ok(await addReceiptLine(container().uow, ctx.userId, uuid.parse(id), input));
});
