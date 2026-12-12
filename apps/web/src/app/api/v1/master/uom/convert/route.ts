import { convertUom } from '@wms/application';
import { uomConvertInput } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

/** POST /api/v1/master/uom/convert */
export const POST = authed(async (ctx) => {
  const input = await parseBody(ctx, uomConvertInput);
  return ok(await convertUom(container().uow, ctx.userId, input));
});
