import { markDeliveryReady } from '@wms/application';
import { uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok } from '@/server/http';

type P = { id: string };

/** POST /api/v1/outbound/picking/{id}/ready */
export const POST = authed<P>(async (ctx, { id }) =>
  ok(await markDeliveryReady(container().uow, ctx.userId, uuid.parse(id))),
);
