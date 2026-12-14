import { sql } from 'drizzle-orm';
import type { Tx } from './tx';
import { rows } from './sql';

/** Ambil nomor urut berikutnya (atomik per scope+tahun UTC). */
export async function nextDocSeq(tx: Tx, scope: string, year: number): Promise<number> {
  const [row] = await rows<{ last_value: number }>(
    tx,
    sql`
    INSERT INTO doc_counter (scope, year, last_value)
    VALUES (${scope}, ${year}, 1)
    ON CONFLICT (scope, year) DO UPDATE
      SET last_value = doc_counter.last_value + 1
    RETURNING last_value
  `,
  );
  if (!row) throw new Error('doc_counter gagal');
  return Number(row.last_value);
}

export function formatYearSeq(prefix: string, year: number, seq: number): string {
  return `${prefix}-${year}-${String(seq).padStart(6, '0')}`;
}
