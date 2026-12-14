import { deleteLocation, getLocation, updateLocation } from '@wms/application';
import { locationUpdate, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string };

/** GET /api/v1/master/locations/{id} */
export const GET = authed<P>(async (ctx, { id }) =>
  ok(await getLocation(container().uow, ctx.userId, uuid.parse(id))),
);

/** PATCH /api/v1/master/locations/{id} */
export const PATCH = authed<P>(async (ctx, { id }) => {
  const input = await parseBody(ctx, locationUpdate);
  return ok(await updateLocation(container().uow, ctx.userId, uuid.parse(id), input));
});

/** DELETE /api/v1/master/locations/{id} */
export const DELETE = authed<P>(async (ctx, { id }) =>
  ok(await deleteLocation(container().uow, ctx.userId, uuid.parse(id))),
);
