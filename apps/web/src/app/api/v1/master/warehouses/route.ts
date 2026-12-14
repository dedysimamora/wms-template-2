import { createWarehouse, listWarehouseOptions } from '@wms/application';
import { warehouseCreate } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

/** GET /api/v1/master/warehouses — lookup gudang */
export const GET = authed(async (ctx) =>
  ok(await listWarehouseOptions(container().uow, ctx.userId)),
);

/** POST /api/v1/master/warehouses */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, warehouseCreate);
  return ok(await createWarehouse(container().uow, ctx.userId, input), { status: 201 });
});
