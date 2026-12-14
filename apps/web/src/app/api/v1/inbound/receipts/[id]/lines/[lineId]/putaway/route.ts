import { putawayReceiptLine } from '@wms/application';
import { receiptPutaway, uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok, parseBody } from '@/server/http';

type P = { id: string; lineId: string };

/** POST /api/v1/inbound/receipts/{id}/lines/{lineId}/putaway */
export const POST = authed<P>(async (ctx, { id, lineId }) => {
  const input = await parseBody(ctx, receiptPutaway);
  return ok(
    await putawayReceiptLine(
      container().uow,
      ctx.userId,
      uuid.parse(id),
      uuid.parse(lineId),
      input.location_id,
    ),
  );
});
