import { confirmDelivery } from '@wms/application';
import { uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok } from '@/server/http';

type P = { id: string };

/** POST /api/v1/outbound/deliveries/{id}/confirm */
export const POST = authed<P>(async (ctx, { id }) =>
  ok(await confirmDelivery(container().uow, ctx.userId, uuid.parse(id))),
);
