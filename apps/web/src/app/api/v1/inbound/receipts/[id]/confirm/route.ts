import { confirmReceipt } from '@wms/application';
import { uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok } from '@/server/http';

type P = { id: string };

/** POST /api/v1/inbound/receipts/{id}/confirm */
export const POST = authed<P>(async (ctx, { id }) =>
  ok(await confirmReceipt(container().uow, ctx.userId, uuid.parse(id))),
);
