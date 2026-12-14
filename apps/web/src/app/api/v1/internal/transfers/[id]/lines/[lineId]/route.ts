import { deleteTransferLine } from '@wms/application';
import { uuid } from '@wms/contracts';
import { container } from '@/server/container';
import { authed, ok } from '@/server/http';

type P = { id: string; lineId: string };

/** DELETE /api/v1/internal/transfers/{id}/lines/{lineId} */
export const DELETE = authed<P>(async (ctx, { id, lineId }) =>
  ok(
    await deleteTransferLine(
      container().uow,
      ctx.userId,
      uuid.parse(id),
      uuid.parse(lineId),
    ),
  ),
);
