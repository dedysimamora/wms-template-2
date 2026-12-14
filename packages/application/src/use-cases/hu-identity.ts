/**
 * Aturan LPN utuh (behavioral D-19 untuk transfer, D-30 untuk delivery), dipakai saat confirm.
 *
 * LPN ikut berpindah/terkirim hanya bila SELURUH isinya diambil dokumen ini ke SATU tujuan. Bila hanya
 * sebagian, LPN tetap di binnya dan barang yang diambil menjadi stok tanpa LPN.
 */

/** Potongan stok yang sudah diambil dari quant; `huId` = LPN asalnya. */
export type TakenPart = { huId: string | null; destId: string };

export type HuPlan = {
  /** LPN utuh → tujuannya. */
  whole: Map<string, string>;
  /** LPN yang habis karena isinya dibagi ke beberapa tujuan. */
  emptied: string[];
};

/**
 * Dinilai per dokumen, bukan per baris: dua baris bisa menghabiskan satu LPN bersama-sama. Karena itu
 * panggil SETELAH semua baris mengambil stok dan SEBELUM stok ditulis di tujuan.
 */
export async function planHus(
  parts: TakenPart[],
  hasStock: (huId: string) => Promise<boolean>,
): Promise<HuPlan> {
  const dests = new Map<string, Set<string>>();
  for (const p of parts)
    if (p.huId) dests.set(p.huId, (dests.get(p.huId) ?? new Set()).add(p.destId));

  const plan: HuPlan = { whole: new Map(), emptied: [] };
  for (const [huId, to] of dests) {
    if (await hasStock(huId)) continue;
    if (to.size === 1) plan.whole.set(huId, [...to][0]!);
    else plan.emptied.push(huId);
  }
  return plan;
}

/** Identitas LPN di tujuan (untuk quant dan ledger): LPN-nya bila utuh, selain itu NULL. */
export const huAtDest = (plan: HuPlan, part: TakenPart) =>
  part.huId && plan.whole.has(part.huId) ? part.huId : null;
